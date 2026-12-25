// Link previews for shared threads and public Live pages have to be in
// the outer HTML. Chat clients don't run the app or open the page's iframe.
import { httpRouter } from 'convex/server';
import { registerStaticRoutes } from '@convex-dev/static-hosting';
import { components, internal } from './_generated/api';
import { httpAction, type ActionCtx } from './_generated/server';
import type { Id } from './_generated/dataModel';
import { MAX_RUNNER_UPLOAD_BYTES } from './sync';
import { PHONE_UPLOADS } from './phone';
import { sha256 } from './lib';
import { handleMcp, MCP_BODY_MAX } from './mcpRpc';
import { handleHook, HOOK_BODY_MAX } from './hookHttp';
import { takeUpload } from './uploads';
import { safeDecode, withCard } from './shareCard';
import { promoteRoute } from './boxImage';
import { capture, TASK_CAPTURE_PATH } from './taskCapture';
import { cappedJson } from './httpJson';
import { readPreviewText } from './livePagePreview';
import { READ_SAMPLE } from './artifacts';
import { steppingFor } from './stepping';
import { validateRowData } from '../runner/src/artifact-tables';
import { isPrivatePrintName } from '../runner/src/print-name';
import {
  ARTIFACT_AUTH_PATH,
  ARTIFACT_PATH,
  ARTIFACT_SLUG,
  artifactAccessRequestSlug,
  artifactAccessStatusSlug,
  artifactDataSlug,
  artifactPage,
  artifactSlug,
  artifactTicketCookie,
  clearArtifactTicketCookie,
  DATA_BRIDGE_LIMITS,
  privateArtifactGate,
  readArtifactTicket,
} from './artifactPage';

const http = httpRouter();

function isSecureRequest(request: Request, url: URL): boolean {
  return url.protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https';
}

http.route({
  path: ARTIFACT_AUTH_PATH,
  method: 'POST',
  handler: httpAction(async (ctx, request) => {
    const auth = request.headers.get('authorization') ?? '';
    const match = /^Bearer\s+(.+)$/i.exec(auth.trim());
    const token = match?.[1]?.trim();
    const deny = (status: number) =>
      new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });
    if (!token) return deny(401);
    const body = await cappedJson(request, 1024);
    if (body === 'tooBig') return deny(413);
    const slug = typeof body?.slug === 'string' && (ARTIFACT_SLUG.test(body.slug) || isPrivatePrintName(body.slug)) ? body.slug : null;
    if (!slug) return deny(400);
    const issued = await ctx.runMutation(internal.sync.issueArtifactView, { token, slug, source: requestSource(request) });
    if (!issued.ok && issued.status === 429) {
      return new Response(null, { status: 429, headers: { 'Cache-Control': 'no-store', 'Retry-After': String(Math.max(1, Math.ceil(issued.retryAfterMs / 1000))) } });
    }
    if (!issued.ok) return deny(issued.status);
    const url = new URL(request.url);
    return new Response(null, {
      status: 204,
      headers: {
        'Cache-Control': 'no-store',
        'Set-Cookie': artifactTicketCookie(slug, issued.ticket, isSecureRequest(request, url)),
      },
    });
  }),
});

// On the hosted site a .png suffix changes no-store to a four-hour
// browser cache lifetime. Keep the URL extensionless so revocation works.
const PREVIEW_SUFFIX = '/card';
const OLD_PREVIEW_SUFFIX = '/card.png';

async function servePreview(ctx: ActionCtx, url: URL, slug: string, legacy: boolean): Promise<Response> {
  const missing = () => new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const revision = url.searchParams.get('v');
  if (!revision || !/^\d{1,15}$/.test(revision)) return missing();
  const key = { slug, version: Number(revision) };
  const source = await ctx.runQuery(internal.artifacts.readPreview, key);
  if (!source) return missing();
  // Chat apps may have saved the first version of the image URL.
  if (legacy) return new Response(null, { status: 302, headers: {
    Location: `${ARTIFACT_PATH}${slug}${PREVIEW_SUFFIX}?v=${revision}`, 'Cache-Control': 'no-store',
  } });
  let png: ArrayBuffer;
  if (source.png) png = source.png;
  else {
    const body = source.storageId ? await ctx.storage.get(source.storageId) : source.html;
    if (!body) return missing();
    const text = await readPreviewText(body, source.title);
    png = await ctx.runAction(internal.renderPreview.renderPreviewImage, text);
    if (!await ctx.runMutation(internal.artifacts.savePreview, { ...key, png })) return missing();
  }
  return new Response(png, { headers: {
    'Content-Type': 'image/png', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
  } });
}

// A print's private link, /a/<name> (API 205). Without a ticket nothing is
// looked up: a name that isn't there gets the same sign-in page as one that
// is, and only a signed-in browser is told it's missing (by POST /a/auth).
// There is no access request, preview image or data URL under a name: those
// routes take a hosted page's random slug only, so they answer 404.
async function servePrivatePrint(ctx: ActionCtx, request: Request, url: URL, name: string): Promise<Response> {
  const ticket = readArtifactTicket(request.headers.get('cookie'));
  const clearHeader = ticket ? { 'Set-Cookie': clearArtifactTicketCookie(name, isSecureRequest(request, url)) } : undefined;
  const print = ticket ? await ctx.runMutation(internal.prints.openPrivatePrint, { name, ticket }) : null;
  return print ? artifactPage(print.html, clearHeader, print.title) : privateArtifactGate(name, clearHeader, { ownerOnly: true });
}

http.route({
  pathPrefix: ARTIFACT_PATH,
  method: 'GET',
  handler: httpAction(async (ctx, request) => {
    const url = new URL(request.url);
    const printName = url.pathname.slice(ARTIFACT_PATH.length);
    if (isPrivatePrintName(printName)) return servePrivatePrint(ctx, request, url, printName);
    // Until the one-time backfill finishes, the old metadata lookup can
    // still read HTML. Ask viewers to retry instead.
    if (steppingFor('artifactBodies') && !await ctx.runQuery(internal.migrations.done, { name: 'artifactBodies' })) {
      return new Response(null, { status: 503, headers: { 'Retry-After': '30', 'Cache-Control': 'no-store' } });
    }
    const suffix = [PREVIEW_SUFFIX, OLD_PREVIEW_SUFFIX].find((s) => url.pathname.endsWith(s));
    const statusSlug = artifactAccessStatusSlug(url.pathname);
    const slug = statusSlug ?? artifactSlug(suffix ? url.pathname.slice(0, -suffix.length) : url.pathname);
    if (!slug) return artifactPage(null);
    const retryAfterMs = await ctx.runMutation(internal.artifacts.admitPageGet, { slug, source: requestSource(request), poll: Boolean(statusSlug) });
    if (retryAfterMs > 0) {
      return new Response(null, { status: 429, headers: {
        'Cache-Control': 'no-store', 'Retry-After': String(Math.ceil(retryAfterMs / 1000)),
      } });
    }
    if (suffix) return servePreview(ctx, url, slug, suffix === OLD_PREVIEW_SUFFIX);
    if (statusSlug) {
      const status = await ctx.runQuery(internal.sync.artifactAccessStatus, { slug: statusSlug });
      if (!status.exists) {
        return new Response(JSON.stringify({ ok: false }), {
          status: 404,
          headers: { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff' },
        });
      }
      return new Response(JSON.stringify({ ok: true, public: status.isPublic }), {
        status: 200,
        headers: { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff' },
      });
    }
    const ticket = readArtifactTicket(request.headers.get('cookie'));
    const clearHeader = ticket
      ? { 'Set-Cookie': clearArtifactTicketCookie(slug, isSecureRequest(request, url)) }
      : undefined;
    const ownerRequested = url.searchParams.get('owner') === '1';
    const artifact = await ctx.runMutation(internal.sync.hostedArtifact, { slug, ticket: ticket ?? undefined, owner: ownerRequested });
    if (!artifact) return artifactPage(null);
    if ('gate' in artifact) {
      return privateArtifactGate(slug, clearHeader, artifact.gate === 'public' ? { publicFallbackUrl: ARTIFACT_PATH + slug } : undefined);
    }
    const { dataToken } = artifact;
    const body = artifact.storageId
      ? await ctx.storage.get(artifact.storageId)
      : artifact.html ?? null;
    const origin = `${isSecureRequest(request, url) ? 'https' : 'http'}://${url.host}`;
    const canonical = new URL(ARTIFACT_PATH + slug, origin);
    const preview = body && artifact.visibility === 'public' && !(artifact.hasTables && ownerRequested)
      ? {
          ...await readPreviewText(body, artifact.title),
          url: canonical,
          image: `${canonical.href}${PREVIEW_SUFFIX}?v=${artifact.previewVersion ?? 0}`,
        }
      : undefined;
    if (!artifact.hasTables) return artifactPage(body, clearHeader, artifact.title, undefined, preview);
    const tables = await ctx.runQuery(internal.sync.artifactTablesForViewer, { slug });
    const owner = dataToken !== undefined;
    return artifactPage(body, clearHeader, artifact.title, {
      endpoint: `${origin}${ARTIFACT_PATH}${slug}/data`,
      mode: owner ? 'owner' : 'public',
      tables: owner ? tables : tables.filter((t) => t.access !== 'owner'),
      ...(owner ? { ownerToken: dataToken } : { ownerSignInUrl: `${ARTIFACT_PATH}${slug}?owner=1` }),
    }, preview);
  }),
});

// A hosted page's tables (API 121). The page's top frame is a sandboxed,
// opaque origin, so this answers CORS for any origin but never reads cookies:
// owner calls carry the slug-scoped bearer token the GET above minted.
const ARTIFACT_DATA_CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Max-Age': '600',
  'Cache-Control': 'no-store',
} as const;
const ARTIFACT_DATA_MAX_BODY = DATA_BRIDGE_LIMITS.maxBytes;

function artifactDataJson(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...ARTIFACT_DATA_CORS, 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff' },
  });
}

// Row data is checked here as well as in the component: Convex refuses some
// keys ($-prefixed, non-ASCII, too many) at the function boundary, which
// would otherwise come back as a 500 rather than the page's mistake.
const rowDataOk = (value: unknown) => validateRowData(value).ok;

export function parseArtifactDataRequest(body: Record<string, unknown>) {
  const str = (v: unknown) => (typeof v === 'string' && v.length <= 128 ? v : null);
  const table = str(body.table);
  switch (body.op) {
    case 'tables':
      return { op: 'tables' as const };
    case 'list': {
      if (!table) return null;
      const limit = body.limit;
      const order = body.order;
      if (limit !== undefined && (typeof limit !== 'number' || !Number.isInteger(limit))) return null;
      if (order !== undefined && order !== 'asc' && order !== 'desc') return null;
      const cursor = body.cursor;
      if (cursor !== undefined && cursor !== null && (typeof cursor !== 'string' || cursor.length === 0 || cursor.length > 4096)) return null;
      return { op: 'list' as const, table, ...(limit !== undefined ? { limit } : {}), ...(order !== undefined ? { order: order as 'asc' | 'desc' } : {}), ...(typeof cursor === 'string' ? { cursor } : {}) };
    }
    case 'add': {
      if (!table || !rowDataOk(body.data)) return null;
      const id = body.id === undefined ? undefined : str(body.id);
      if (id === null) return null;
      return { op: 'add' as const, table, data: body.data, ...(id !== undefined ? { id } : {}) };
    }
    case 'update': {
      const id = str(body.id);
      if (!table || !id || !rowDataOk(body.patch)) return null;
      return { op: 'update' as const, table, id, patch: body.patch };
    }
    case 'remove': {
      const id = str(body.id);
      if (!table || !id) return null;
      const tableId = body.tableId === undefined ? undefined : str(body.tableId);
      if (tableId === null) return null;
      const createdAt = typeof body.createdAt === 'number' && Number.isFinite(body.createdAt) ? body.createdAt : undefined;
      return { op: 'remove' as const, table, id, ...(tableId !== undefined ? { tableId } : {}), ...(createdAt !== undefined ? { createdAt } : {}) };
    }
    default:
      return null;
  }
}

http.route({
  pathPrefix: ARTIFACT_PATH,
  method: 'OPTIONS',
  handler: httpAction(async (_ctx, request) => {
    const slug = artifactDataSlug(new URL(request.url).pathname);
    return new Response(null, { status: slug ? 204 : 404, headers: ARTIFACT_DATA_CORS });
  }),
});

// Count visitors together unless the deployment has a replacing proxy.
// Read deployment configuration only. The request URL may use a custom domain.
export function requestSource(request: Request, env: Record<string, string | undefined> = process.env): string {
  const cloud = /^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)?\.convex\.cloud\/?$/i.test(env.CONVEX_CLOUD_URL ?? '');
  if (!cloud && env.ARTIFACT_TRUST_PROXY !== '1') return '';
  const first = (request.headers.get('x-forwarded-for') ?? '').split(',').map((part) => part.trim()).find((part) => part !== '') ?? '';
  return sourcePrefix(first).slice(0, 64);
}

function sourcePrefix(address: string): string {
  let ip = address.replace(/^\[|\](?::\d+)?$/g, '').replace(/%.*$/, '').toLowerCase();
  if (!ip.includes(':')) return ip;
  // A dotted IPv4 tail (::ffff:198.51.100.2) as the two groups it stands for.
  const dotted = /^(.*:)(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
  if (dotted) {
    const b = dotted.slice(2).map(Number);
    if (b.some((n) => n > 255)) return ip;
    ip = `${dotted[1]}${((b[0]! << 8) | b[1]!).toString(16)}:${((b[2]! << 8) | b[3]!).toString(16)}`;
  }
  const halves = ip.split('::');
  if (halves.length > 2) return ip;
  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 2 ? missing < 1 : missing !== 0) return ip;
  const groups = [...head, ...Array<string>(halves.length === 2 ? missing : 0).fill('0'), ...tail];
  if (!groups.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return ip;
  const words = groups.map((g) => parseInt(g, 16));
  if (words.slice(0, 5).every((w) => w === 0) && words[5] === 0xffff) return [words[6]! >> 8, words[6]! & 0xff, words[7]! >> 8, words[7]! & 0xff].join('.');
  return `${words.slice(0, 3).map((w) => w.toString(16)).join(':')}:${(words[3]! & 0xff00).toString(16)}::/56`;
}

http.route({
  pathPrefix: ARTIFACT_PATH,
  method: 'POST',
  handler: httpAction(async (ctx, request) => {
    const reqUrl = new URL(request.url);
    const pathname = reqUrl.pathname;
    const accessSlug = artifactAccessRequestSlug(pathname);
    if (accessSlug) {
      const accessHeaders = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff' };
      const contentType = (request.headers.get('content-type') ?? '').split(';')[0]?.trim().toLowerCase();
      if (contentType !== 'application/json') {
        return new Response(JSON.stringify({ ok: false, error: 'Unsupported media type.' }), { status: 415, headers: accessHeaders });
      }
      const fetchSite = (request.headers.get('sec-fetch-site') ?? '').trim().toLowerCase();
      if (fetchSite && fetchSite !== 'same-origin') {
        return new Response(JSON.stringify({ ok: false, error: 'Cross-site requests are not allowed.' }), { status: 403, headers: accessHeaders });
      }
      const origin = request.headers.get('origin');
      if (origin !== null) {
        let originHost: string | null = null;
        try { originHost = new URL(origin).host; } catch {}
        if (!originHost || originHost !== reqUrl.host) {
          return new Response(JSON.stringify({ ok: false, error: 'Cross-origin requests are not allowed.' }), { status: 403, headers: accessHeaders });
        }
      }
      const body = await cappedJson(request, 512);
      if (body === 'tooBig') {
        return new Response(JSON.stringify({ ok: false, error: 'Request is too large.' }), { status: 413, headers: accessHeaders });
      }
      if (body === null) {
        return new Response(JSON.stringify({ ok: false, error: 'Invalid JSON request.' }), { status: 400, headers: accessHeaders });
      }
      const name = typeof body.name === 'string' ? body.name : undefined;
      const res = await ctx.runMutation(internal.sync.requestArtifactAccess, {
        slug: accessSlug,
        ...(name !== undefined ? { name } : {}),
        source: requestSource(request),
      });
      if (!res.ok) {
        return new Response(JSON.stringify({ ok: false, error: res.error }), { status: res.status, headers: accessHeaders });
      }
      return new Response(JSON.stringify({ ok: true, status: res.state }), { status: 200, headers: accessHeaders });
    }
    const slug = artifactDataSlug(pathname);
    if (!slug) return artifactDataJson(404, { ok: false, error: 'Not found.' });
    const auth = request.headers.get('authorization');
    let token: string | undefined;
    if (auth !== null) {
      const match = /^Bearer\s+(\S+)$/i.exec(auth.trim());
      if (!match) return artifactDataJson(401, { ok: false, error: 'Owner session expired. Reload the page to sign in again.' });
      token = match[1];
    }
    const body = await cappedJson(request, ARTIFACT_DATA_MAX_BODY);
    if (body === 'tooBig') return artifactDataJson(413, { ok: false, error: 'Request is too large.' });
    // The page's own mistake in its row data, said plainly.
    const rowCheck = body?.op === 'add' ? validateRowData(body.data) : body?.op === 'update' ? validateRowData(body.patch) : null;
    if (rowCheck && !rowCheck.ok) return artifactDataJson(400, { ok: false, error: rowCheck.error });
    const req = body ? parseArtifactDataRequest(body) : null;
    if (!req) return artifactDataJson(400, { ok: false, error: 'Invalid request.' });
    const args = { slug, req, source: requestSource(request), ...(token !== undefined ? { token } : {}) };
    try {
      let res;
      if (req.op === 'tables' || req.op === 'list') {
        res = await ctx.runQuery(internal.sync.artifactDataHttpRead, args);
        // Reads are counted one in READ_SAMPLE (artifacts.ts), so most cost no write.
        if (res.counted && Math.random() * READ_SAMPLE < 1) {
          // A count lost to a busy moment only undercounts; the read stands.
          try {
            await ctx.runMutation(internal.sync.countArtifactRead, { slug, source: args.source, counted: res.counted });
          } catch {}
        }
      } else {
        res = await ctx.runMutation(internal.sync.artifactDataHttp, args);
      }
      return artifactDataJson(res.status, res.ok ? { ok: true, result: res.result } : { ok: false, error: res.error });
    } catch {
      return artifactDataJson(500, { ok: false, error: 'Something went wrong. Try again.' });
    }
  }),
});

// No other site may put these pages in a frame. Framed out of sight, a
// thread's link and then the Open button of the website's own "Open this in
// another app?" question (web/src/link-confirm.tsx) could be clicked through
// a page laid over them, the address never seen: a shared page (/s/) needs
// no sign-in for that (Daybreak 139, cross-lab review, 17 Nov 2026).
// frame-ancestors has to be a header; a <meta> CSP ignores it.
export const NO_FRAMES = { 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "frame-ancestors 'none'" } as const;

export function noFrames(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [k, value] of Object.entries(NO_FRAMES)) headers.set(k, value);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

http.route({
  pathPrefix: '/s/',
  method: 'GET',
  handler: httpAction(async (ctx, request) => {
    const url = new URL(request.url);
    const slug = safeDecode(url.pathname.slice('/s/'.length).replace(/\/$/, ''));
    const html = await indexHtml(ctx, url);
    if (!html) return new Response('Not Found', { status: 404, headers: { 'Content-Type': 'text/plain' } });
    const card = slug && !slug.includes('/') ? await ctx.runQuery(internal.share.preview, { slug }) : null;
    return new Response(card ? withCard(html, card, url) : html, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        // Sharing can stop at any time; a cached card would outlive it.
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        ...NO_FRAMES,
      },
    });
  }),
});

// A shared thread's picture: /share/image/<slug>/<id>, the URL share:view
// and the /s/ card give anyone with the link (share.ts sharedImageUrl).
// Served only while the thread is still shared under that link, checked
// at every request (share:shareImageFile), never cached, so stopping
// sharing stops the pictures at once too (Daybreak, 15 Nov 2026).
http.route({
  pathPrefix: '/share/image/',
  method: 'GET',
  handler: httpAction(async (ctx, request) => {
    const gone = () => new Response('Not Found', { status: 404, headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' } });
    const parts = new URL(request.url).pathname.slice('/share/image/'.length).split('/');
    if (parts.length !== 2) return gone();
    let slug: string;
    let id: string;
    try {
      [slug, id] = parts.map(decodeURIComponent) as [string, string];
    } catch {
      return gone();
    }
    const file = await ctx.runQuery(internal.share.shareImageFile, { slug, id });
    const blob = file ? await ctx.storage.get(file.storageId) : null;
    if (!file || !blob) return gone();
    return new Response(blob, {
      status: 200,
      headers: {
        'Content-Type': file.mediaType,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
        // The page and link previews load it from other origins.
        'Cross-Origin-Resource-Policy': 'cross-origin',
        'Access-Control-Allow-Origin': '*',
      },
    });
  }),
});

// A published Print's page, /p/<slug> or /p/<name>: index.html with the
// print's title, summary and preview image in the meta tags, so its link
// unfurls in Slack, X or iMessage as the print rather than as "Threadbear".
http.route({
  pathPrefix: '/p/',
  method: 'GET',
  handler: httpAction(async (ctx, request) => {
    const url = new URL(request.url);
    const slug = safeDecode(url.pathname.slice('/p/'.length).replace(/\/$/, ''));
    const html = await indexHtml(ctx, url);
    if (!html) return new Response('Not Found', { status: 404, headers: { 'Content-Type': 'text/plain' } });
    const found = slug && !slug.includes('/') ? await ctx.runQuery(internal.prints.preview, { slug }) : null;
    const card = found && {
      title: found.title,
      description: found.description,
      image: found.hasImage ? `${url.origin}/print/image/${encodeURIComponent(slug)}` : undefined,
    };
    return new Response(card ? withCard(html, card, url, 'website') : html, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        // Unpublishing can happen at any time; a cached card would outlive it.
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        ...NO_FRAMES,
      },
    });
  }),
});

// A published Print's preview image, /print/image/<slug>: checked against
// the print on every request (prints:ogImageFile), so unpublishing stops it.
http.route({
  pathPrefix: '/print/image/',
  method: 'GET',
  handler: httpAction(async (ctx, request) => {
    const gone = () => new Response('Not Found', { status: 404, headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' } });
    const slug = safeDecode(new URL(request.url).pathname.slice('/print/image/'.length).replace(/\/$/, ''));
    if (!slug || slug.includes('/')) return gone();
    const file = await ctx.runQuery(internal.prints.ogImageFile, { slug });
    const blob = file ? await ctx.storage.get(file.storageId) : null;
    if (!file || !blob) return gone();
    return new Response(blob, {
      status: 200,
      headers: {
        'Content-Type': file.mediaType,
        // Short, so crawlers don't refetch on every unfurl but unpublishing still wins soon.
        'Cache-Control': 'public, max-age=300',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'Cross-Origin-Resource-Policy': 'cross-origin',
        'Access-Control-Allow-Origin': '*',
      },
    });
  }),
});

// The push relay asks here whether a /register that named this deployment
// really came from it (push.ts relayInstall, relay/convex/http.ts): it posts
// back the nonce the registration carried, which only this deployment has.
// Answers nothing else, so it tells a caller only whether a guess was right.
http.route({
  path: '/relay/verify',
  method: 'POST',
  handler: httpAction(async (ctx, request) => {
    const b = await cappedJson(request, 1024);
    if (b === 'tooBig') return new Response('request body too large', { status: 413 });
    const nonce = typeof b?.nonce === 'string' && /^[0-9a-f]{48}$/.test(b.nonce) ? b.nonce : null;
    const ok = nonce ? await ctx.runMutation(internal.devices.takeRelayCheck, { nonce }) : false;
    return new Response(JSON.stringify({ ok }), { status: ok ? 200 : 404, headers: { 'Content-Type': 'application/json' } });
  }),
});

// The box-image workflow promoting the image a new box boots, with a GitHub
// Actions OIDC token (boxImage.ts says what it checks).
http.route({ path: '/box-image/promote', method: 'POST', handler: promoteRoute });

// The upload routes below take their one-use ticket the same way
// (uploads.ts takeUpload): claimed before the body is read, the body read
// no further than the cap, and a file the finish doesn't keep deleted.

// A runner key's uploads (sync:iconUploadUrl hands out this URL with a
// one-use ticket): the file is stored here and recorded as that runner's,
// so its key can attach it, and only it (docs/protocol/keys.md, "Runner keys").
// Answers { storageId } as Convex's own upload URL does, so the runner's
// uploader is the same for both. 429: over an allowance, try again later;
// 403: this ticket won't do.
http.route({
  path: '/runner/upload',
  method: 'POST',
  handler: httpAction(async (ctx, request) =>
    takeUpload(ctx, request, { maxBytes: MAX_RUNNER_UPLOAD_BYTES, claim: internal.sync.claimUpload, finish: internal.sync.finishUpload, refused: 'upload refused: a bad or used ticket, or a revoked key' }),
  ),
});

// The archive's text files (archive:textUploadUrl hands out this URL with a
// one-use ticket, to any key but a box's): stored here, recorded and counted
// at their real size against the archive's own allowance and cap, never the
// pictures' (archiveFiles.ts), and deleted after a day if no row names them.
// 429: at the cap or over the allowance, try again later.
http.route({
  path: '/archive/upload',
  method: 'POST',
  handler: httpAction(async (ctx, request) =>
    takeUpload(ctx, request, { maxBytes: MAX_RUNNER_UPLOAD_BYTES, claim: internal.archive.claimTextUpload, finish: internal.archive.finishTextUpload, refused: 'upload refused: a bad or used ticket, or a revoked key' }),
  ),
});

// A picture the main Mac's runner sends to another runner's thread
// (relay:pictureUploadUrl hands out this URL with a one-use ticket): stored
// here and recorded (relayUploads), so a command can name it and one that
// never went out is found and deleted after a day.
http.route({
  path: '/relay/upload',
  method: 'POST',
  handler: httpAction(async (ctx, request) =>
    takeUpload(ctx, request, { maxBytes: MAX_RUNNER_UPLOAD_BYTES, claim: internal.relay.claimRelayUpload, finish: internal.relay.finishRelayUpload, refused: 'upload refused: a bad or used ticket' }),
  ),
});

// A phone's photo (phone:imageUploadUrl hands out this URL with a one-use
// ticket): stored here and recorded as that phone token's (phoneUploads), so
// only its own commands can send it and only it can discard it, and one
// never sent is found and deleted after a day. Answers { storageId } as
// Convex's own upload URL does, which is what the iPhone app reads.
http.route({
  path: '/phone/upload',
  method: 'POST',
  handler: httpAction(async (ctx, request) =>
    takeUpload(ctx, request, { maxBytes: PHONE_UPLOADS.maxBytes, claim: internal.phone.claimPhoneUpload, finish: internal.phone.finishPhoneUpload, refused: 'upload refused: a bad or used ticket, or a revoked phone' }),
  ),
});

// Outside agents (Grok Bot): Threadbear as a remote MCP server, with an
// agent key (mcp.ts, mcpRpc.ts; docs/convex-backend.md "Outside agents").
// Only internal functions are called, and only after the key's check.
const mcp = httpAction(async (ctx, request) => {
  const headers = request.headers;
  const tooBig = () => new Response(JSON.stringify({ error: 'too big' }), { status: 413, headers: { 'Content-Type': 'application/json' } });
  const length = Number(headers.get('content-length') ?? 0);
  if (request.method === 'POST' && (!Number.isFinite(length) || length > MCP_BODY_MAX)) return tooBig();
  // Read no more than the cap, whatever Content-Length said (or if it said nothing).
  let body = '';
  if (request.method === 'POST' && request.body) {
    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MCP_BODY_MAX) {
        await reader.cancel();
        return tooBig();
      }
      chunks.push(value);
    }
    const all = new Uint8Array(size);
    let at = 0;
    for (const c of chunks) {
      all.set(c, at);
      at += c.byteLength;
    }
    body = new TextDecoder().decode(all);
  }
  const auth = headers.get('authorization') ?? '';
  const presented = /^Bearer\s+(tba_[0-9a-f]{64})$/i.exec(auth.trim())?.[1] ?? '';
  const hash = presented ? await sha256(presented) : '';
  // The caller's address as Convex saw it, never a header the caller can set
  // (X-Forwarded-For would let it pick a new one each try). Without it, bad
  // keys still meet the global limit.
  const meta = await (ctx as { meta?: { getRequestMetadata?: () => Promise<{ ip: string | null }> } }).meta?.getRequestMetadata?.().catch(() => undefined);
  const ip = meta?.ip ?? 'unknown';
  const now = Date.now();
  const out = await handleMcp(
    { method: request.method, header: (n) => headers.get(n), body },
    {
      begin: (tool) => ctx.runMutation(internal.mcp.begin, { hash, tool, ip, now }),
      listThreads: (agent, view, projectId) => ctx.runQuery(internal.mcp.listThreads, { agent: agent as never, view, ...(projectId === undefined ? {} : { projectId }) }),
      readThread: (agent, threadId, limit) => ctx.runQuery(internal.mcp.readThread, { agent: agent as never, threadId, ...(limit === undefined ? {} : { limit }) }),
      listProjects: (agent) => ctx.runQuery(internal.mcp.listProjects, { agent: agent as never }),
      listPrints: (agent, limit, cursor) => ctx.runQuery(internal.mcp.listPrints, { agent: agent as never, ...(limit === undefined ? {} : { limit }), ...(cursor === undefined ? {} : { cursor }) }),
      readPrint: (agent, slug, offset, limit) => ctx.runQuery(internal.mcp.readPrint, { agent: agent as never, slug, ...(offset === undefined ? {} : { offset }), ...(limit === undefined ? {} : { limit }) }),
      startThread: (agent, text) => ctx.runMutation(internal.mcp.startThread, { agent: agent as never, text }),
      sendMessage: (agent, threadId, text) => ctx.runMutation(internal.mcp.sendMessage, { agent: agent as never, threadId, text }),
      iconUrl: new URL('/icon.png', process.env.CONVEX_SITE_URL || request.url).href,
    },
  );
  return new Response(out.body ?? null, { status: out.status, headers: out.headers });
});
http.route({ path: '/mcp', method: 'POST', handler: mcp });
http.route({ path: '/mcp', method: 'GET', handler: mcp });
http.route({ path: '/mcp', method: 'DELETE', handler: mcp });

// Webhooks (webhooks.ts, hookHttp.ts): POST /hook/<key> starts a thread or
// messages one. Exact routes still win over this prefix. The body is read
// no further than the cap, whatever Content-Length says.
const hook = httpAction(async (ctx, request) => {
  const headers = request.headers;
  const tooBig = () => new Response(JSON.stringify({ error: 'too big' }), { status: 413, headers: { 'Content-Type': 'application/json' } });
  const length = Number(headers.get('content-length') ?? 0);
  if (request.method === 'POST' && (!Number.isFinite(length) || length > HOOK_BODY_MAX)) return tooBig();
  let body = '';
  if (request.method === 'POST' && request.body) {
    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > HOOK_BODY_MAX) {
        await reader.cancel();
        return tooBig();
      }
      chunks.push(value);
    }
    const all = new Uint8Array(size);
    let at = 0;
    for (const c of chunks) {
      all.set(c, at);
      at += c.byteLength;
    }
    body = new TextDecoder().decode(all);
  }
  // Convex's own view of the caller's address, never a header it can set.
  const meta = await (ctx as { meta?: { getRequestMetadata?: () => Promise<{ ip: string | null }> } }).meta?.getRequestMetadata?.().catch(() => undefined);
  const ip = meta?.ip ?? 'unknown';
  const now = Date.now();
  const out = await handleHook({ method: request.method, path: new URL(request.url).pathname, header: (n) => headers.get(n), body }, (a) =>
    ctx.runMutation(internal.webhooks.deliver, { hash: a.hash, ip, now, body: a.body, contentType: a.contentType, ...(a.dedupe ? { dedupe: a.dedupe } : {}) }),
  );
  return new Response(out.body, { status: out.status, headers: out.headers });
});
http.route({ pathPrefix: '/hook/', method: 'POST', handler: hook });

// The profile page (profile.ts) at /profile, and at the front page when
// Mike has it shown there: index.html with the page's name, bio and picture
// in the meta tags, so a link to his site unfurls as him, as /s/ does for a
// shared thread. Exact routes, which Convex matches before any path prefix,
// so the static routes below go on serving everything else. At / the page
// itself still decides: signed in, Mike gets his threads.
for (const path of ['/profile', '/'] as const) {
  http.route({
    path,
    method: 'GET',
    handler: httpAction(async (ctx, request) => {
      const url = new URL(request.url);
      const html = await indexHtml(ctx, url);
      if (!html) return new Response('Not Found', { status: 404, headers: { 'Content-Type': 'text/plain' } });
      const card = await ctx.runQuery(internal.profile.card, { home: path === '/' });
      return new Response(card ? withCard(html, card, url, 'profile') : html, {
        status: 200,
        // Publishing can stop at any time; a cached card would outlive it.
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...NO_FRAMES },
      });
    }),
  });
}

// A task from one of Mike's shortcuts, with a key that only adds tasks
// (taskCapture.ts). Off unless the deployment has its env set.
http.route({ path: TASK_CAPTURE_PATH, method: 'POST', handler: capture });

// The site's own pages go out with NO_FRAMES too. registerStaticRoutes has
// no option for headers, so it registers onto this stand-in router, which
// wraps each handler it's given (an httpAction's _handler is the function it
// was made from).
registerStaticRoutes(
  {
    route: (spec: Parameters<typeof http.route>[0]) => {
      const inner = (spec.handler as unknown as { _handler?: (ctx: unknown, request: Request) => Promise<Response> })._handler;
      // A newer Convex without _handler fails the deploy here, rather than
      // serving pages without the header.
      if (typeof inner !== 'function') throw new Error("static-hosting's handler can't be wrapped: NO_FRAMES needs another way in");
      http.route({ ...spec, handler: httpAction(async (ctx, request) => noFrames(await inner(ctx, request))) });
    },
  } as unknown as typeof http,
  components.staticHosting,
);

export default http;

// The site's index.html, from whichever of the three places the component
// keeps files (registerStaticRoutes reads them the same way).
async function indexHtml(ctx: ActionCtx, url: URL): Promise<string | null> {
  const asset = await ctx.runQuery(components.staticHosting.lib.resolveAssetForHttp, { path: '/index.html' });
  if (asset?.blobId) return text(fetch(`${url.origin}/fs/blobs/${asset.blobId}`));
  if (asset?.storageUrl) return text(fetch(asset.storageUrl));
  if (asset?.appStorageId) return (await (await ctx.storage.get(asset.appStorageId as Id<'_storage'>))?.text()) ?? null;
  return null;
}

async function text(response: Promise<Response>): Promise<string | null> {
  const r = await response;
  return r.ok ? r.text() : null;
}
