// The large-site render benchmark's pure pieces: argument parsing, the generated site, and the
// scaling verdict. The build itself runs from the documented script/CI step, not every unit test.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { checkScaling, generateSite, parseSizes } from "../scripts/render-benchmark.ts";

test("--sizes accepts two increasing page counts and rejects bad input", () => {
  assert.deepEqual(parseSizes("200,600"), [200, 600]);
  assert.deepEqual(parseSizes("1000, 3000"), [1000, 3000]);
  assert.throws(() => parseSizes("200"), /two whole page counts/);
  assert.throws(() => parseSizes("0,600"), /two whole page counts/);
  assert.throws(() => parseSizes("2.5,600"), /two whole page counts/);
  assert.throws(() => parseSizes("600,200"), /at least 2\.5 times/);
  assert.throws(() => parseSizes("200,400"), /at least 2\.5 times/);
});

test("the generated site has one linked Markdown page per requested page", () => {
  const dir = mkdtempSync(join(tmpdir(), "render-benchmark-site-"));
  try {
    generateSite(dir, 12);
    const files = readdirSync(join(dir, "page")).sort();
    assert.equal(files.length, 12);
    assert.ok(existsSync(join(dir, "mizzen.yml")));
    const first = readFileSync(join(dir, "page/page-0.md"), "utf8");
    assert.match(first, /title: Page 0/);
    assert.match(first, /layout: doc/);
    assert.match(first, /\/page\/page-1\//);
    assert.match(first, /\/page\/page-11\//);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("linear scaling passes while a superlinear build fails with both sides named", () => {
  assert.deepEqual(checkScaling([{ pages: 200, ms: 1000 }, { pages: 600, ms: 2500 }]), []);
  const problems = checkScaling([{ pages: 200, ms: 1000 }, { pages: 600, ms: 9000 }]);
  assert.equal(problems.length, 1);
  assert.match(problems[0] ?? "", /600 pages took 9000 ms against 1000 ms at 200 pages/);
  assert.match(problems[0] ?? "", /growth per page is 3\.00x \(limit 2x/);
});

test("the absolute ceiling fails a slow build even when the ratio looks linear", () => {
  const problems = checkScaling([{ pages: 200, ms: 1000 }, { pages: 600, ms: 5000 }], {
    maxNormalizedGrowth: 10,
    maxMsPerPage: 1,
    startupAllowanceMs: 0,
  });
  assert.deepEqual(problems, ["600 pages took 5000 ms, over the 600 ms ceiling"]);
  assert.deepEqual(checkScaling([{ pages: 10, ms: 1 }]), ["the benchmark needs at least two samples"]);
});
