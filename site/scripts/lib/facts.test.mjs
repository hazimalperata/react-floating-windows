import assert from "node:assert/strict";
import { test } from "node:test";
import { compareSizes, measuredSizes, sizesInFacts, sizesInReadme, toKb } from "./facts.mjs";

test("bytes become kilobytes of a thousand, to two decimals", () => {
  assert.equal(toKb(21028), 21.03);
  assert.equal(toKb(9328), 9.33);
  assert.equal(toKb(1000), 1);
});

test("the measured sizes are read by entry name", () => {
  const report = [
    { name: "react entry (index)", size: 21028 },
    { name: "core entry (core/index)", size: 9328 },
    { name: "typical app (parts and hooks by name)", size: 21274 },
  ];
  assert.deepEqual(measuredSizes(report), { react: 21.03, core: 9.33 });
  assert.throws(() => measuredSizes([]), /no entry named/);
});

test("the sizes are read from facts.ts and from the README sentence", () => {
  assert.deepEqual(sizesInFacts("reactEntryKb: 21.03,\n coreEntryKb: 9.33,"), {
    react: 21.03,
    core: 9.33,
  });
  assert.throws(() => sizesInFacts("reactEntryKb: 21.03,"), /coreEntryKb/);
  const sentence =
    "- Size: the React entry is 21.03 kB, and that includes the core; the core entry on its own is 9.33 kB. Measured.";
  assert.deepEqual(sizesInReadme(sentence), { react: 21.03, core: 9.33 });
  assert.throws(() => sizesInReadme("nothing here"), /no sentence/);
});

test("every place that differs from the measurement is named", () => {
  const measured = { react: 21.03, core: 9.33 };
  assert.deepEqual(
    compareSizes({ measured, facts: { react: 21.03, core: 9.33 }, readme: measured }),
    [],
  );
  const problems = compareSizes({
    measured,
    facts: { react: 21.03, core: 9.4 },
    readme: { react: 21.1, core: 9.33 },
  });
  assert.equal(problems.length, 2);
  assert.ok(
    problems.some((line) => /facts\.ts: the core entry is 9\.4 kB, measured 9\.33 kB/.test(line)),
  );
  assert.ok(problems.some((line) => /README: the react entry is 21\.1 kB/.test(line)));
});
