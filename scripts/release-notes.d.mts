// Types for scripts/release-notes.mjs, so that its test can import it under `strict`.
export function sectionFor(changelog: string, version: string): string;
export function distTagFor(version: string): "latest" | "next";
export function checkRelease(input: {
  tag: string;
  packageVersion: string;
  changelog: string;
}):
  | { ok: true; version: string; distTag: "latest" | "next"; notes: string }
  | { ok: false; error: string };
