// A published print's short link, /p/<name> (API 192): lowercase letters,
// digits and dashes, 3 to 40 of them, starting and ending with a letter or
// digit. The runner checks it before asking, the backend again.
export const PRINT_NAME = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;

// A print's private link, /a/<name> (API 198), has the same shape. It never
// takes a name the /a/ routes use themselves, nor one that could be a hosted
// page's random slug (convex/artifactPage.ts ARTIFACT_SLUG). The Mac app's
// sign-in link (desktop/core/src/thread_link.rs) and the website's
// (web/src/token.ts) let through the same names.
const PRIVATE_RESERVED = new Set(['auth', 'data', 'card', 'access-request', 'access-status']);
export function isPrivatePrintName(name: string): boolean {
  return PRINT_NAME.test(name) && !PRIVATE_RESERVED.has(name) && !/^[a-f0-9]{32}$/.test(name);
}
export const PRIVATE_NAME_RULE = 'a private link is 3 to 40 lowercase letters, digits and dashes, starting and ending with a letter or digit, and not a word Threadbear uses there itself (auth, data, card)';
