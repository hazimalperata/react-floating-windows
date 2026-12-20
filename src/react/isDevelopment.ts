/** What every development warning of the package starts with. */
export const LOG_PREFIX = "react-window-modals:";

/**
 * Development builds only. A bundler replaces `process.env.NODE_ENV` with a literal; a page
 * with no bundler has no `process`, the read throws, and that counts as production. A
 * `typeof process` guard would be wrong: bundlers leave it in, and in a browser it is
 * "undefined" even in development.
 */
export function isDevelopment(): boolean {
  try {
    return process.env.NODE_ENV !== "production";
  } catch {
    return false;
  }
}
