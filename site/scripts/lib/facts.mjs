/**
 * The pure parts of the facts check: sizes in kilobytes, the numbers in `facts.ts` and in the
 * README, and the list of mismatches. The script that measures is `scripts/check-facts.mjs`.
 */

/** The size check reports bytes; the site and the README say kB, to two decimals. */
export function toKb(bytes) {
  return Math.round(bytes / 10) / 100;
}

/** The two measured sizes from `size-limit --json`, by the names in `.size-limit.json`. */
export function measuredSizes(report) {
  const find = (name) => {
    const entry = report.find((item) => item.name === name);
    if (!entry) throw new Error(`size-limit reports no entry named "${name}"`);
    return toKb(entry.size);
  };
  return { react: find("react entry (index)"), core: find("core entry (core/index)") };
}

export function sizesInFacts(text) {
  const read = (key) => {
    const match = text.match(new RegExp(`\\b${key}:\\s*([0-9]+(?:\\.[0-9]+)?)`));
    if (!match) throw new Error(`facts.ts has no ${key}`);
    return Number(match[1]);
  };
  return { react: read("reactEntryKb"), core: read("coreEntryKb") };
}

export function sizesInReadme(text) {
  const match = text.match(
    /the React entry is ([0-9]+(?:\.[0-9]+)?) kB[^.]*?the core entry on its own is ([0-9]+(?:\.[0-9]+)?) kB/,
  );
  if (!match) throw new Error("the README has no sentence with the React entry and core sizes");
  return { react: Number(match[1]), core: Number(match[2]) };
}

/** One line for each place that does not equal the measurement. */
export function compareSizes({ measured, facts, readme }) {
  const problems = [];
  for (const key of ["react", "core"]) {
    if (facts[key] !== measured[key]) {
      problems.push(`facts.ts: the ${key} entry is ${facts[key]} kB, measured ${measured[key]} kB`);
    }
    if (readme[key] !== measured[key]) {
      problems.push(`README: the ${key} entry is ${readme[key]} kB, measured ${measured[key]} kB`);
    }
  }
  return problems;
}
