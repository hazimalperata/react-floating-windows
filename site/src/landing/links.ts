/** Internal addresses, built from the site's base path so they hold under any deployment path. */
const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

export const DOCS_HREF = `${BASE}/docs/`;
export const EXAMPLES_HREF = `${BASE}/examples/`;
