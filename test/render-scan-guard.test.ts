// Render paths must not add whole-site page or whole-collection record scans. The scanner ignores
// comments and strings, compares counts with the checked-in baseline, and fails on a new scan or a
// stale baseline entry, so the guard ratchets only down.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  baselineOf,
  baselinePath,
  compareScans,
  maskNonCode,
  scanCalls,
  scanRenderSources,
  type ScanBaseline,
} from "../scripts/scan-guard.ts";

test("the scanner finds a site page scan, a collection record scan, and ignores comments and strings", () => {
  const source = [
    "// site.pages.find(() => true)",
    'const note = "site.pages.some(() => true)";',
    "const half = total / 2;",
    "const page = site.pages.find((candidate) => candidate.url === url);",
    "const record = collection.records.filter((entry) => entry.id === id);",
    "const optional = site.pages?.some((candidate) => candidate.url === url);",
    "const formatted = site.pages",
    "  .filter((candidate) => candidate.ok);",
    "const last = collection.records.findLastIndex((entry) => entry.ok);",
    "const templated = `${site.pages.some((entry) => entry.ok)}`;",
    "const all = site.pages.every((entry) => entry.ok);",
    "for (const page of collection.records) console.log(page);",
  ].join("\n");
  const masked = maskNonCode(source);
  assert.deepEqual(scanCalls(masked), [
    ".pages.find(",
    ".records.filter(",
    ".pages.some(",
    ".pages.filter(",
    ".records.findLastIndex(",
    ".pages.some(",
    ".pages.every(",
    ".records.for...of",
  ]);
  assert.equal(masked.split("\n").length, source.split("\n").length, "masking keeps line numbers");
  for (const line of [
    "const half = total / 2;",
    "const half = i++ / 2;",
    "const half = i-- / 2;",
    "const share = result.delete / 2;",
    "const value = other?.return / 2;",
  ]) {
    const next = maskNonCode(`${line}\nconst page = site.pages.find(() => true);\n`);
    assert.match(next, /site\.pages\.find\(/, line);
  }
});

test("the current source matches its checked-in baseline", () => {
  const baseline = JSON.parse(readFileSync(baselinePath, "utf8")) as ScanBaseline;
  assert.deepEqual(compareScans(scanRenderSources(), baseline), []);
});

test("a new scan in an existing file fails and says what to do", () => {
  const baseline: ScanBaseline = { entries: [{ file: "layouts/a.ts", call: ".pages.find(", count: 1, reason: "existing" }] };
  const findings = [
    { file: "layouts/a.ts", line: 3, call: ".pages.find(" },
    { file: "layouts/a.ts", line: 9, call: ".pages.filter(" },
  ];
  assert.deepEqual(compareScans(findings, baseline), [
    "layouts/a.ts: new .pages.filter( at line 9; index the lookup instead of adding a full-list scan",
  ]);
});

test("removing an allowed scan demands the baseline ratchet down", () => {
  const baseline: ScanBaseline = { entries: [{ file: "layouts/a.ts", call: ".pages.find(", count: 1, reason: "existing" }] };
  assert.deepEqual(compareScans([], baseline), ["layouts/a.ts: baseline .pages.find( is gone; run `node scripts/scan-guard.ts --write` to remove it"]);
  assert.deepEqual(baselineOf([], baseline).entries, []);
});
