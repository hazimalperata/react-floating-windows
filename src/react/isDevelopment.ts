/** What every development warning of the package starts with. */
export const LOG_PREFIX = "react-floating-windows:";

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

/** What each owner (a store, a root) was already warned about. */
const warned = new WeakMap<object, Set<string>>();

/** A development warning about a mistake, once per `owner` and `key`. */
export function warnOnce(owner: object, key: string, message: string): void {
  if (!isDevelopment()) return;
  const keys = warned.get(owner) ?? new Set<string>();
  warned.set(owner, keys);
  if (keys.has(key)) return;
  keys.add(key);
  console.warn(`${LOG_PREFIX} ${message}`);
}
