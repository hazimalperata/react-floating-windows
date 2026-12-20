import assert from "node:assert/strict";
import { test } from "node:test";
import {
  checkAddressForm,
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

test("anchors are the ids and names of a page, also on a code block, but not inside its text", () => {
  const anchors = extractAnchors(
    `<h2 id="close">x</h2><a name="old"></a><pre id="block"><code>&lt;i id="in-code"&gt;</code></pre>`,
  );
  assert.equal(anchors.has("close"), true);
  assert.equal(anchors.has("old"), true);
  assert.equal(anchors.has("block"), true);
  assert.equal(anchors.has("in-code"), false);
});

const B = "/react-floating-windows/";

test("script, island, image and srcset addresses are references, good and broken alike", () => {
  const html = `
    <script type="module" src="${B}_astro/a.js"></script>
    <script type="module" src="${B}_astro/broken.js"></script>
    <astro-island component-url="${B}_astro/Island.js" renderer-url="${B}_astro/client.js"
      before-hydration-url="${B}_astro/before.js"></astro-island>
    <video poster="${B}poster.png"></video>
    <img srcset="${B}one.png 1x, ${B}two.png 2x" src="${B}one.png">
    <link rel="modulepreload" href="${B}_astro/a.js">`;
  const expected = [
    `${B}_astro/a.js`,
    `${B}_astro/broken.js`,
    `${B}_astro/Island.js`,
    `${B}_astro/client.js`,
    `${B}_astro/before.js`,
    `${B}poster.png`,
    `${B}one.png`,
    `${B}_astro/a.js`,
    `${B}one.png`,
    `${B}two.png`,
  ];
  assert.deepEqual(extractReferences(html).sort(), expected.sort());
});

test("a script's body, a style's body and a code block are still ignored", () => {
  const html = `<script>load("src=\\"${B}fake.js\\"")</script><script>x = ' src="/nope.js" '</script>
    <style>a { background: url(x) } /* href="/nope.css" */</style>
    <pre><code>&lt;img src="/nope.png"&gt;</code></pre>`;
  assert.deepEqual(extractReferences(html), []);
});

test("an empty fragment is a fault anywhere", () => {
  assert.match(checkAddressForm("#", false) ?? "", /empty fragment/);
  assert.match(checkAddressForm("/react-floating-windows/docs/#", false) ?? "", /empty fragment/);
  assert.equal(checkAddressForm("#close", false), null);
});

test("on 404.html only absolute, root-relative and own-page addresses are allowed", () => {
  assert.match(checkAddressForm("docs/", true) ?? "", /relative address/);
  assert.match(checkAddressForm("../docs/", true) ?? "", /relative address/);
  assert.equal(checkAddressForm("/react-floating-windows/docs/", true), null);
  assert.equal(checkAddressForm("https://github.com/x", true), null);
  assert.equal(
    checkAddressForm("https://hazimalperata.github.io/react-floating-windows/", true),
    null,
  );
  assert.equal(checkAddressForm("#main", true), null);
  assert.equal(checkAddressForm("docs/", false), null);
});
