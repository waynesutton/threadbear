// A shared thread on the website (docs/website.md, "Sharing"): /s/<slug>,
// read-only and live. share:view is the only function that takes no phone
// token. Anyone may ask; it answers only while the thread's `share` (as
// the runner mirrored it) is "link".
//
// Readers get the thread's title, when it started, which model ran it, its
// messages (with what the page needs to fold each turn's work the way the
// apps do: origin, summary, turn), one line per tool call. Pictures stay
// private to the owner along with folders, accounts, costs and approvals.
//
// Mike's own phone or browser token also reads it while it isn't shared,
// and gets `manage` so the page can offer Stop sharing and Share again
// (phone:share, a command the runner applies).
import { ConvexError, v, type Infer } from 'convex/values';
import { internalQuery, query, type QueryCtx, type ActionCtx } from './_generated/server';
import type { Doc } from './_generated/dataModel';
import { checkPhoneToken, listOwnerKeys, pageLimit } from './lib';
import { internal } from './_generated/api';
import { docBytes, isOwnerKey } from './runnerAccess';

const PAGE_DEFAULT = 80;
// The web share page opens with a live first page of 400 rows and reads older
// rows with beforeSeq in chunks of 200 (share.tsx). Capped at 400 for the live
// query (PAGE_MAX_LIVE) and 200 for chunks with beforeSeq (PAGE_MAX_CHUNK), so
// older clients or pages that grew the live query stop there rather than
// rereading up to 2,000 rows on every new message.
const PAGE_MAX_LIVE = 400;
const PAGE_MAX_CHUNK = 200;
const PAGE_BYTES = 8 * 1024 * 1024;

const message = v.object({
  seq: v.number(),
  role: v.union(v.literal('user'), v.literal('assistant'), v.literal('tool')),
  text: v.string(),
  origin: v.optional(v.string()),
  toolKind: v.optional(v.string()),
  summary: v.optional(v.boolean()),
  plan: v.optional(v.boolean()), // a Plan first plan (API 72), kept out of the turn's fold
  planDecision: v.optional(v.union(v.literal('go'), v.literal('revise'))), // what became of it (API 76)
  turn: v.optional(v.string()),
  // What woke a turn and why the runner sent its own message (API 98), so
  // the page's dividers say what the Mac's do (Codex's review, 23 Nov).
  wokeBy: v.optional(v.array(v.object({ kind: v.string(), description: v.string() }))),
  wakeReason: v.optional(v.string()),
  // How many pictures a user's message came with, only while the page's
  // pictures are hidden: it says there was one.
  pictures: v.optional(v.number()),
  at: v.string(),
});

// A picture in a shared thread. `src` is set for one the agent put in its
// text as Markdown, which the page swaps for `url`; without it the picture
// goes after the row with the greatest seq at or before its own (an
// attachment on Mike's message, or what a tool handed back).
export const shareImage = v.object({
  seq: v.number(),
  src: v.optional(v.string()),
  url: v.string(),
  width: v.optional(v.number()),
  height: v.optional(v.number()),
});

// A link is one thread's (sync.ts slugState). Two rows with one slug, from
// before that was checked, show neither rather than guess which is meant.
async function threadBySlug(ctx: QueryCtx, slug: string): Promise<Doc<'threads'> | null> {
  if (!slug || slug.length > 100) return null;
  const rows = await ctx.db
    .query('threads')
    .withIndex('by_share_slug', (q) => q.eq('share.slug', slug))
    .take(2);
  if (rows.length !== 1) return null;
  // A retired link shows nothing, whatever row has it (Codex Security, 21
  // Nov 2026, finding 161): the owner putting one back clears its tombstones.
  if (await ctx.db.query('threadTombstones').withIndex('by_slug', (q) => q.eq('slug', slug)).first()) return null;
  return rows[0]!;
}

// Shared without its pictures (API 191). Checked wherever a shared picture is
// given out, so turning them off hides them at once, whether or not the
// runner has dropped the files yet.
const picturesHidden = (t: Doc<'threads'>): boolean => t.share?.pictures === false;

async function isMike(ctx: QueryCtx, token?: string): Promise<boolean> {
  if (!token) return false;
  try {
    await checkPhoneToken(ctx, token);
    return true;
  } catch {
    return false;
  }
}

// At most this many pictures in one answer, whatever a page asks: each row is
// a few KB (sync.ts checkPicture), so this keeps a page's pictures to about a
// MB. The newest, as that's what's on screen; a thread with more than this
// many from its oldest shown row shows the newest of them.
export const IMAGES_MAX = 300;

// This deployment's website (CONVEX_SITE_URL), without a last slash, or
// undefined when it isn't set. A shared thread's link is <site>/s/<slug>.
export function siteUrl(): string | undefined {
  return process.env.CONVEX_SITE_URL?.replace(/\/+$/, '') || undefined;
}

export async function imagesFrom(ctx: QueryCtx, threadId: string, from: number, before?: number) {
  const out: { seq: number; src?: string; url: string; width?: number; height?: number }[] = [];
  const rows = await ctx.db.query('shareImages').withIndex('by_thread_seq', (q) => (before === undefined ? q.eq('threadId', threadId).gte('seq', from) : q.eq('threadId', threadId).gte('seq', from).lt('seq', before))).order('desc').take(IMAGES_MAX);
  rows.reverse();
  for (const img of rows) {
    const url = await pictureUrl(ctx, 'shareImages', img);
    if (!url) continue;
    out.push({ seq: img.seq, ...(img.src ? { src: img.src } : {}), url, ...(img.width ? { width: img.width } : {}), ...(img.height ? { height: img.height } : {}) });
  }
  return out;
}

// A thread's pictures for Mike's own phone (replyImages, API 24), never for
// share:view: a shared page gets only what was uploaded for it. A file both
// pinned and shown in a reply goes once, in the reply, and one pinned twice
// goes at the first pin.
export const phoneImage = v.object({
  seq: v.number(),
  src: v.optional(v.string()),
  pinned: v.optional(v.boolean()),
  url: v.string(),
  width: v.optional(v.number()),
  height: v.optional(v.number()),
  // A reply's (API 95): what it is, so a live page (text/html, stored as
  // plain bytes) is fetched into a sealed view rather than decoded.
  mediaType: v.optional(v.string()),
});

export async function replyImagesFrom(ctx: QueryCtx, threadId: string, from: number, before?: number) {
  const rows = await ctx.db.query('replyImages').withIndex('by_thread_seq', (q) => (before === undefined ? q.eq('threadId', threadId).gte('seq', from) : q.eq('threadId', threadId).gte('seq', from).lt('seq', before))).order('desc').take(IMAGES_MAX);
  rows.reverse();
  const inReplies = new Set(rows.filter((r) => r.src).map((r) => r.path));
  const out: { seq: number; src?: string; pinned?: boolean; url: string; width?: number; height?: number; mediaType?: string }[] = [];
  for (const img of rows) {
    // A design review's still (API 86) is phone:reviewImages', not the thread's.
    if (img.src?.startsWith('review:')) continue;
    if (img.pinned) {
      if (inReplies.has(img.path)) continue;
      inReplies.add(img.path);
    }
    const url = await pictureUrl(ctx, 'replyImages', img);
    if (!url) continue;
    out.push({ seq: img.seq, ...(img.src ? { src: img.src } : {}), ...(img.pinned ? { pinned: true } : {}), url, ...(img.width ? { width: img.width } : {}), ...(img.height ? { height: img.height } : {}) , mediaType: img.mediaType });
  }
  return out;
}

export const view = query({
  // beforeSeq: only rows before it, for a page that has scrolled back past
  // its live first page, read once (web/src/share-history.ts).
  args: { slug: v.string(), token: v.optional(v.string()), limit: v.optional(v.number()), beforeSeq: v.optional(v.number()) },
  returns: v.union(
    v.object({ state: v.literal('gone') }),
    v.object({
      state: v.literal('ok'),
      title: v.string(),
      createdAt: v.optional(v.string()),
      // The CLI and the model id ("claude", "claude-opus-5-5"), for the
      // page's byline.
      provider: v.optional(v.string()),
      model: v.optional(v.string()),
      running: v.boolean(),
      working: v.optional(v.string()),
      lastActivityAt: v.string(),
      messages: v.array(message),
      images: v.array(shareImage),
      // False: shared without its pictures (API 191), so `images` is empty
      // and the page says "Private picture" where one was.
      pictures: v.optional(v.boolean()),
      hasMore: v.boolean(),
      // Only for Mike: whether it's shared now, for the page's controls.
      // `pictures` as on the row: absent, its runner can't leave them out.
      manage: v.optional(v.object({ threadId: v.string(), shared: v.boolean(), pictures: v.optional(v.boolean()) })),
    }),
  ),
  handler: async (ctx, { slug, token, limit, beforeSeq }) => {
    const t = await threadBySlug(ctx, slug);
    if (!t?.share) return { state: 'gone' as const };
    const shared = t.share.access === 'link';
    const mike = await isMike(ctx, token);
    const hidden = picturesHidden(t);
    if (!shared && !mike) return { state: 'gone' as const };
    const want = pageLimit(limit, PAGE_DEFAULT, beforeSeq === undefined ? PAGE_MAX_LIVE : PAGE_MAX_CHUNK);
    const out: Infer<typeof message>[] = [];
    // At most one more than the page, and PAGE_BYTES of it: a page of big
    // rows stops short, saying there's more, rather than going past what a
    // query may read.
    let hasMore = false;
    let bytes = 0;
    if (beforeSeq !== undefined && !Number.isFinite(beforeSeq)) throw new ConvexError({ kind: 'invalid', message: 'beforeSeq must be a number' });
    const rows = ctx.db.query('messages').withIndex('by_thread_seq', (q) => (beforeSeq === undefined ? q.eq('threadId', t.threadId) : q.eq('threadId', t.threadId).lt('seq', beforeSeq)));
    for await (const m of rows.order('desc')) {
      // A login's note (API 78) names the owner's logins: never on a page
      // anyone with the link can read, and not counted as one of its rows.
      // Its bytes are: a runner key can write notes of any size, and a run
      // of them would take the read past what a query may (Codex's review).
      if (m.role === 'note') {
        if ((bytes += docBytes(m)) > PAGE_BYTES) {
          hasMore = true;
          break;
        }
        continue;
      }
      if (out.length >= want || (bytes += docBytes(m)) > PAGE_BYTES) {
        hasMore = true;
        break;
      }
      out.push({
        seq: m.seq,
        role: m.role,
        text: m.text,
        ...(m.origin ? { origin: m.origin } : {}),
        ...(m.toolKind ? { toolKind: m.toolKind } : {}),
        ...(m.summary ? { summary: true } : {}),
        ...(m.plan ? { plan: true } : {}),
        ...(m.plan && m.planDecision ? { planDecision: m.planDecision } : {}),
        ...(m.turn ? { turn: m.turn } : {}),
        ...(m.wokeBy?.length ? { wokeBy: m.wokeBy.map((w) => ({ kind: w.kind, description: w.description })) } : {}),
        ...(m.role === 'user' && m.origin === 'runner' && m.wakeReason ? { wakeReason: m.wakeReason } : {}),
        ...(hidden && m.role === 'user' && m.pictures ? { pictures: m.pictures } : {}),
        at: m.at,
      });
    }
    out.reverse();
    return {
      state: 'ok' as const,
      title: t.title,
      createdAt: t.createdAt,
      provider: t.provider,
      ...(t.model ? { model: t.model } : {}),
      running: t.status === 'running' || t.status === 'starting',
      ...(t.working ? { working: t.working } : {}),
      lastActivityAt: t.lastActivityAt,
      messages: out,
      // The page's pictures only: an older page's stop where the next begins.
      // A share slug alone never grants access to pictures. Shared without
      // them, Mike sees the page as everyone else does, so none for him either.
      images: mike && !hidden ? await imagesFrom(ctx, t.threadId, hasMore ? (out[0]?.seq ?? 0) : 0, beforeSeq) : [],
      ...(hidden ? { pictures: false } : {}),
      hasMore,
      ...(mike ? { manage: { threadId: t.threadId, shared, ...(t.share.pictures === undefined ? {} : { pictures: t.share.pictures }) } } : {}),
    };
  },
});

// What a link to a shared thread unfurls as in Slack, X or iMessage (the
// /s/ route in http.ts puts it in the page's meta tags): its title, the
// start of its last reply. Null for a link that
// isn't shared, which then unfurls as plain Threadbear.
export const preview = internalQuery({
  args: { slug: v.string() },
  returns: v.union(v.null(), v.object({ title: v.string(), description: v.string(), image: v.optional(v.string()) })),
  handler: async (ctx, { slug }) => {
    const t = await threadBySlug(ctx, slug);
    if (t?.share?.access !== 'link') return null;
    let description = '';
    let read = 0;
    for await (const m of ctx.db.query('messages').withIndex('by_thread_seq', (q) => q.eq('threadId', t.threadId)).order('desc')) {
      if (++read > 200) break;
      if (m.role === 'assistant' && m.text.trim()) {
        description = plainText(m.text);
        break;
      }
    }
    return { title: t.title || 'Untitled', description };
  },
});

// Markdown as one line of plain text, cut at a word near 200 characters.
// Each line or list item ends in a full stop, so bullets don't run
// together. web/src/format.ts has the same for the page's own preview.
export function plainText(md: string): string {
  const lines = md
    .replace(/```[\s\S]*?```/g, '\n')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*\*|__|`/g, '')
    .split('\n')
    .map((l) => l.replace(/^\s*(?:#{1,6}\s+|>\s*|[-*+]\s+|\d+[.)]\s+)/, '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const flat = lines.map((l, i) => (i < lines.length - 1 && !/[.!?:…]$/.test(l) ? `${l}.` : l)).join(' ');
  if (flat.length <= 200) return flat;
  const cut = flat.slice(0, 200);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 150))}…`;
}

type PictureTable = 'shareImages' | 'replyImages' | 'heldPictures';
const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);

// Phone and runner pairings trust the deployment's HTTP host. A custom
// domain for human-facing links must not change where clients send a token.
function privatePictureSite() {
  const cloud = process.env.CONVEX_CLOUD_URL;
  if (cloud && /^https:\/\/[a-z0-9.-]+\.convex\.cloud\/?$/.test(cloud)) {
    return cloud.replace(/\.cloud\/?$/, '.site');
  }
  return siteUrl();
}

export function commandPictureUrl(id: string) {
  const site = privatePictureSite();
  if (!site) throw new Error('Threadbear site URL missing');
  return site + '/private/image/commandFiles/' + encodeURIComponent(id);
}

export async function pictureUrl(ctx: QueryCtx, table: PictureTable, img: Doc<PictureTable>) {
  // Clips, sounds and sandboxed HTML have separate players.
  if (!img.mediaType.startsWith('image/')) return ctx.storage.getUrl(img.storageId);
  if (!(await ctx.db.system.get('_storage', img.storageId))) return null;
  const site = privatePictureSite();
  return site ? `${site}/private/image/${table}/${encodeURIComponent(img._id)}` : null;
}

export const privatePicture = internalQuery({
  args: { token: v.string(), table: v.string(), id: v.string() },
  returns: v.union(v.null(), v.object({ storageId: v.id('_storage'), mediaType: v.string() })),
  handler: async (ctx, { token, table, id }) => {
    if (table !== 'shareImages' && table !== 'replyImages' && table !== 'heldPictures') return null;
    if (table !== 'replyImages' || !isOwnerKey(token, listOwnerKeys())) {
      try { await checkPhoneToken(ctx, token); } catch { return null; }
    }
    const rowId = ctx.db.normalizeId(table, id);
    const img = rowId && await ctx.db.get(table, rowId);
    if (!img || !IMAGE_TYPES.has(img.mediaType)) return null;
    const thread = await ctx.db.query('threads').withIndex('by_threadId', q => q.eq('threadId', img.threadId)).unique();
    return thread ? { storageId: img.storageId, mediaType: img.mediaType } : null;
  },
});

export async function servePicture(ctx: ActionCtx, request: Request): Promise<Response> {
  const headers = {
    'Cache-Control': 'private, no-store',
    'Access-Control-Allow-Origin': '*',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
  };
  const token = /^Bearer (\S+)$/i.exec(request.headers.get('authorization') ?? '')?.[1];
  if (!token) return new Response(null, { status: 401, headers });
  const gone = () => new Response(null, { status: 404, headers });
  const match = /^\/private\/image\/(shareImages|replyImages|heldPictures|commandFiles)\/([^/]{1,160})$/.exec(new URL(request.url).pathname);
  if (!match) return gone();
  let id: string;
  try { id = decodeURIComponent(match[2]); } catch { return gone(); }
  const file = match[1] === 'commandFiles'
    ? await ctx.runQuery(internal.sync.commandPicture, { key: token, id })
    : await ctx.runQuery(internal.share.privatePicture, { token, table: match[1], id });
  if (!file) return gone();
  const blob = await ctx.storage.get(file.storageId);
  return blob ? new Response(blob, { headers: { ...headers, 'Content-Type': file.mediaType } }) : gone();
}
