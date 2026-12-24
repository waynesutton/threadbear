// Published Prints, for whoever reads them (docs/protocol.md, "Prints"):
// anyone with a print's link, and the phone and website signed in as the
// user. The runner writes them (sync.ts publishPrint).
import { v } from 'convex/values';
import { internalMutation, internalQuery, query, type QueryCtx } from './_generated/server';
import type { Doc } from './_generated/dataModel';
import { checkPhoneToken } from './lib';
import { consumeViewTicket } from './artifacts';
import { PRINT_NAME } from '../runner/src/print-name';

const OG_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

async function printBySlug(ctx: QueryCtx, slug: string): Promise<Doc<'prints'> | null> {
  if (!slug || slug.length > 64) return null;
  let rows = await ctx.db
    .query('prints')
    .withIndex('by_slug', (q) => q.eq('slug', slug))
    .take(2);
  // Then a short link its user asked for (sync.ts namePrint).
  if (rows.length === 0 && PRINT_NAME.test(slug)) {
    rows = await ctx.db
      .query('prints')
      .withIndex('by_name', (q) => q.eq('name', slug))
      .take(2);
  }
  return rows.length === 1 ? rows[0]! : null;
}

// Extracts a plain-text meta description from the print's HTML when its summary is empty.
function metaDescription(html: string): string {
  const m = html.match(/<meta\s[^>]*name=["']description["'][^>]*content=["']([^"']{1,400})["']/i)
    ?? html.match(/<meta\s[^>]*content=["']([^"']{1,400})["'][^>]*name=["']description["']/i);
  return m?.[1]?.replace(/\s+/g, ' ').trim() ?? '';
}

// The print behind a link, for the website's /p/<slug>. The only thing
// here with no sign-in: the slug is the secret, 16 random bytes its runner
// made, unless its user gave the print a short name to share. Two rows with one slug show neither.
export const view = query({
  args: { slug: v.string() },
  returns: v.union(
    v.object({ state: v.literal('gone') }),
    v.object({ state: v.literal('ok'), title: v.string(), kind: v.string(), version: v.number(), summary: v.string(), html: v.string(), updatedAt: v.string() }),
  ),
  handler: async (ctx, { slug }) => {
    const row = await printBySlug(ctx, slug);
    if (!row) return { state: 'gone' as const };
    const { title, kind, version, summary, html, updatedAt } = row;
    return { state: 'ok' as const, title, kind, version, summary, html, updatedAt };
  },
});

// What a link to a published Print unfurls as in Slack, X or iMessage
// (the /p/ route in http.ts puts it in the page's meta tags).
export const preview = internalQuery({
  args: { slug: v.string() },
  returns: v.union(v.null(), v.object({ title: v.string(), description: v.string(), hasImage: v.boolean() })),
  handler: async (ctx, { slug }) => {
    const row = await printBySlug(ctx, slug);
    if (!row) return null;
    const description = row.summary.trim() || metaDescription(row.html);
    return { title: row.title || 'Untitled', description, hasImage: row.ogImageStorageId !== undefined };
  },
});

// The OG preview image /print/image/<slug> serves (http.ts), checked on
// every request so unpublishing stops serving the image immediately.
export const ogImageFile = internalQuery({
  args: { slug: v.string() },
  returns: v.union(v.null(), v.object({ storageId: v.id('_storage'), mediaType: v.string() })),
  handler: async (ctx, { slug }) => {
    const row = await printBySlug(ctx, slug);
    if (!row?.ogImageStorageId) return null;
    const mediaType = row.ogImageMediaType && OG_IMAGE_TYPES.has(row.ogImageMediaType) ? row.ogImageMediaType : 'application/octet-stream';
    return { storageId: row.ogImageStorageId, mediaType };
  },
});

// The published prints, newest first, without their HTML: for the cards in
// replies and a list, on the phone and the website. At most 200 (the most
// a runner can publish), so the read is bounded.
// runnerId says which runner made each: ids come from titles, so two runners
// can have the same one. A phone copes without it, so no API number.
export const list = query({
  args: { token: v.string() },
  returns: v.array(v.object({ runnerId: v.string(), id: v.string(), slug: v.string(), title: v.string(), kind: v.string(), version: v.number(), summary: v.string(), updatedAt: v.string() })),
  handler: async (ctx, { token }) => {
    await checkPhoneToken(ctx, token);
    const rows = await ctx.db.query('prints').take(400);
    return rows
      .map(({ runnerId, id, slug, title, kind, version, summary, updatedAt }) => ({ runnerId, id, slug, title, kind, version, summary, updatedAt }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },
});

// A print's private link, /a/<name> (API 198), for the /a/ route in http.ts.
// The ticket (POST /a/auth, 30 s, one use) is checked before the name is
// looked up, and every refusal is the same null, so nobody without a sign-in
// learns whether a name is there.
export const openPrivatePrint = internalMutation({
  args: { name: v.string(), ticket: v.string() },
  returns: v.union(v.null(), v.object({ title: v.string(), html: v.string() })),
  handler: async (ctx, { name, ticket }) => {
    if (!(await consumeViewTicket(ctx, ticket, name))) return null;
    const row = await ctx.db.query('privatePrints').withIndex('by_name', (q) => q.eq('name', name)).unique();
    return row && { title: row.title, html: row.html };
  },
});
