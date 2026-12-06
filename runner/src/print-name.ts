// A published print's short link, /p/<name> (API 142): lowercase letters,
// digits and dashes, 3 to 40 of them, starting and ending with a letter or
// digit. The runner checks it before asking, the backend again.
export const PRINT_NAME = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;
