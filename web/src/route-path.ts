// Which page an address is (route.ts). Apart from the browser, so a test
// can run it.

import { searchWords, type At } from './open-at.ts';

// 'work' is Mike's Tasks workspace; 'tasks' stays this copy's own Tasks.
export type RailView = 'tasks' | 'work' | 'scheduled' | 'projects' | 'runners' | 'usage';
// A project's page names its runner too (/projects/<runnerId>/<id>): a
// project id is only its runner's own, and another runner can use the same
// one (Daybreak finding 141). An address with the id alone, from before,
// has no runnerId, and its page says the project's gone.
// machines: the backend's state machines (machines.tsx), for the deployment's owner.
export type Route = { page: 'list' } | { page: 'new' } | { page: 'machines' } | { page: 'thread'; threadId: string; at?: At } | { page: 'share'; slug: string } | { page: 'print'; slug: string } | { page: 'profile' } | { page: 'signin' } | { page: RailView; id?: string; runnerId?: string };

// A path part as text, or undefined for a bad % escape (/s/%zz): that's the
// list, as decodeURIComponent throwing there stopped the app loading at all.
function decode(s: string): string | undefined {
  try {
    return decodeURIComponent(s);
  } catch {
    return undefined;
  }
}

// A message in a thread, with the words that found it. After the #, so the
// words searched for never go to the server with the page's address. Only what
// parseAt keeps of them, from a start of any length a browser takes: a whole
// pasted log makes an address it refuses, and half an emoji can't be written in one.
const WORDS_FROM = 1_000;
export function messagePath(threadId: string, seq: number, words?: string): string {
  const q = searchWords((words ?? '').slice(0, WORDS_FROM)).join(' ');
  return `/t/${encodeURIComponent(threadId)}#m=${seq}${q ? `&q=${encodeURIComponent(q)}` : ''}`;
}

function parseAt(hash: string): At | undefined {
  const m = hash.match(/^#m=(\d{1,15})(?:&q=([^&]*))?$/);
  if (!m) return undefined;
  const words = m[2] ? searchWords(decode(m[2]) ?? '').join(' ') : undefined;
  return { seq: Number(m[1]), ...(words ? { words } : {}) };
}

export function parsePath(pathname: string, hash = ''): Route {
  const s = pathname.match(/^\/s\/([^/]+)\/?$/);
  if (s) {
    const slug = decode(s[1]);
    return slug === undefined ? { page: 'list' } : { page: 'share', slug };
  }
  // A published print (print.tsx), the profile page (profile.tsx; "/@<name>"
  // from before there was one page per site) and how to sign in.
  // A runner's random slug, or a short name its user gave the print.
  const pr = pathname.match(/^\/p\/([A-Za-z0-9_-]{16,64}|[a-z0-9][a-z0-9-]{1,38}[a-z0-9])\/?$/);
  if (pr) return { page: 'print', slug: pr[1] };
  if (/^\/(profile|@[A-Za-z0-9-]{1,40})\/?$/.test(pathname)) return { page: 'profile' };
  if (/^\/signin\/?$/.test(pathname)) return { page: 'signin' };
  const m = pathname.match(/^\/t\/([^/]+)\/?$/);
  if (m) {
    const threadId = decode(m[1]);
    const at = parseAt(hash);
    return threadId === undefined ? { page: 'list' } : { page: 'thread', threadId, ...(at ? { at } : {}) };
  }
  if (/^\/new\/?$/.test(pathname)) return { page: 'new' };
  if (/^\/machines\/?$/.test(pathname)) return { page: 'machines' };
  const p = pathname.match(/^\/projects\/([^/]+)\/([^/]+)\/?$/);
  if (p) {
    const runnerId = decode(p[1]);
    const id = decode(p[2]);
    return runnerId === undefined || id === undefined ? { page: 'list' } : { page: 'projects', runnerId, id };
  }
  const v = pathname.match(/^\/(tasks|work|scheduled|projects|runners|usage)(?:\/([^/]+))?\/?$/);
  if (v) {
    if (!v[2]) return { page: v[1] as RailView };
    const id = decode(v[2]);
    return id === undefined ? { page: 'list' } : { page: v[1] as RailView, id };
  }
  return { page: 'list' };
}
