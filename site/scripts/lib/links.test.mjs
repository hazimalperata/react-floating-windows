import assert from "node:assert/strict";
import { test } from "node:test";
import {
  checkBasePrefix,
  extractAnchors,
  extractReferences,
  isExternal,
  resolveReference,
} from "./links.mjs";

const PAGE = "/react-floating-windows/docs/parts/";

test("an address resolves to a file of the build, with the base path stripped", () => {
  assert.deepEqual(resolveReference("/react-floating-windows/docs/hooks/", PAGE), {
    file: "docs/hooks/index.html",
    fragment: "",
  });
  assert.deepEqual(resolveReference("/react-floating-windows/", PAGE), {
    file: "index.html",
    fragment: "",
  });
  assert.deepEqual(resolveReference("/react-floating-windows/og.png?v=2#x", PAGE), {
    file: "og.png",
    fragment: "x",
  });
});

test("a relative address resolves against the page it is on", () => {
  assert.equal(resolveReference("../hooks/", PAGE).file, "docs/hooks/index.html");
  assert.equal(resolveReference("#close", PAGE).fragment, "close");
});

test("the site's own absolute address is internal, other origins are external", () => {
  assert.equal(
    resolveReference("https://hazimalperata.github.io/react-floating-windows/docs/", PAGE).file,
    "docs/index.html",
  );
  assert.equal(isExternal("https://github.com/x"), true);
  assert.equal(isExternal("mailto:a@b.c"), true);
  assert.equal(isExternal("//cdn.example/x.js"), true);
  assert.deepEqual(resolveReference("https://github.com/x", PAGE), { skip: true });
});

test("an address outside the base path is a problem", () => {
  assert.ok(resolveReference("/docs/", PAGE).problem);
  assert.match(checkBasePrefix("/docs/") ?? "", /does not start with/);
  assert.equal(checkBasePrefix("/react-floating-windows/docs/"), null);
  assert.equal(checkBasePrefix("../x/"), null);
});

test("references come from href and src, never from code or script text", () => {
  const html = `<a href="/react-floating-windows/a/">a</a><img src='/react-floating-windows/b.png'>
    <pre><code>&lt;a href="/not-a-link/"&gt;</code></pre>
    <script>const s = ' href="/also-not/" ';</script>
    <meta property="og:image" content="https://hazimalperata.github.io/react-floating-windows/og.png">
    <meta name="description" content="text">`;
  assert.deepEqual(extractReferences(html), [
    "/react-floating-windows/a/",
    "/react-floating-windows/b.png",
    "https://hazimalperata.github.io/react-floating-windows/og.png",
  ]);
});

test("anchors are the ids and names of a page", () => {
  const anchors = extractAnchors(`<h2 id="close">x</h2><a name="old"></a><pre id="in-code"></pre>`);
  assert.equal(anchors.has("close"), true);
  assert.equal(anchors.has("old"), true);
  assert.equal(anchors.has("in-code"), false);
});
