// Pagefind writes its ready-made interfaces next to the index. The site draws its own dialog and
// only loads pagefind.js, the worker, the wasm, the index and the fragments, so the interface
// files would be deployed and never requested.
import { readdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "dist", "pagefind");
const unused = /^pagefind-(ui|component-ui|modular-ui|highlight)\./;
for (const name of readdirSync(dir)) {
  if (unused.test(name)) {
    rmSync(join(dir, name));
    console.log(`trim-pagefind: removed ${name}`);
  }
}
