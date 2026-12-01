import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { loadCorpus, pagesOf } from "../scorecard/corpus.ts";
import { badgeOf } from "../scorecard/badge.ts";
import { mergeRows } from "../scorecard/measures/no-js.ts";
import { kindOf } from "../scorecard/measures/size.ts";
import { rangeOf, round } from "../scorecard/ranges.ts";
import { parseArgs, sample } from "../scorecard/run.ts";
import { fileFor } from "../scorecard/serve.ts";
import { schemaAt } from "../scripts/report.ts";
import { validate } from "../src/report-schema.ts";
import { behindOf, totalsOf, type ScorecardReport } from "../src/scorecard-report.ts";
import { fixtureReport } from "./scorecard-fixture.ts";

const schema = schemaAt("scorecard.schema.json");

test("a range is the lowest, middle and highest run, and an even count averages the middle two", () => {
  assert.deepEqual(rangeOf([5, 1, 3]), { min: 1, median: 3, max: 5 });
  assert.deepEqual(rangeOf([4, 2, 8, 6]), { min: 2, median: 5, max: 8 });
  assert.throws(() => rangeOf([]), /at least one run/);
  assert.equal(round(1.23456, 2), 1.23);
});

test("the schema accepts a complete report and rejects one that lost or invented a field", () => {
  assert.deepEqual(validate(schema, fixtureReport()), []);
  const missing = fixtureReport() as Record<string, unknown>;
  delete missing.commit;
  assert.match(validate(schema, missing).join("\n"), /commit is missing/);
  const extra = { ...fixtureReport(), mood: "great" };
  assert.match(validate(schema, extra).join("\n"), /mood is not a documented field/);
  const wrongTool = { ...fixtureReport(), tool: "other" };
  assert.ok(validate(schema, wrongTool).length > 0);
});

test("the run reads its flags and refuses a bad count", () => {
  assert.deepEqual(parseArgs([]), { lighthouseRuns: 3 });
  const parsed = parseArgs(["--only", "lateen,vitepress", "--lighthouse-runs", "0", "--report", "/tmp/x"]);
  assert.deepEqual(parsed.only, ["lateen", "vitepress"]);
  assert.equal(parsed.lighthouseRuns, 0);
  assert.equal(parsed.reportDir, "/tmp/x");
  assert.throws(() => parseArgs(["--lighthouse-runs", "1.5"]), /whole number/);
  assert.throws(() => parseArgs(["--only"]), /needs a value/);
});

test("the sampled pages are the same for every site and leave out what a site lacks", () => {
  const corpus = loadCorpus();
  const pages = ["en", "fa"].flatMap((lang) => pagesOf(corpus, lang as "en" | "fa").map((page) => ({ lang, slug: page.slug, url: `/${lang}/${page.slug}/`, title: page.title })));
  const sampled = sample(pages as never);
  assert.equal(sampled.all.length, pages.length);
  assert.ok(sampled.rtl.length > 0 && sampled.rtl.every((page) => page.lang === "fa"));
  assert.deepEqual(sample(pages.filter((page) => page.slug !== "01-index") as never).lighthouse.some((page) => page.slug === "01-index"), false);
});

test("the shared corpus is the same on every run: fifteen English pages, five Persian, each with a title", () => {
  const corpus = loadCorpus();
  assert.equal(pagesOf(corpus, "en").length, 15);
  assert.equal(pagesOf(corpus, "fa").length, 5);
  for (const page of corpus.pages) assert.ok(page.title.length > 0, page.file);
  assert.deepEqual(loadCorpus().pages.map((page) => page.slug), corpus.pages.map((page) => page.slug));
});

test("a row passes only when it passed on every page, and the failure says how many failed", () => {
  const row = (ok: boolean) => ({ id: "search", label: "Search", ok, checked: "c", seen: ok ? "fine" : "none" });
  const merged = mergeRows([
    { url: "/a/", rows: [row(true)] },
    { url: "/b/", rows: [row(false)] },
  ]);
  assert.equal(merged[0]?.ok, false);
  assert.match(merged[0]?.seen ?? "", /1 of 2 pages failed/);
  assert.equal(mergeRows([{ url: "/a/", rows: [row(true)] }])[0]?.ok, true);
});

test("a resource counts as JavaScript, CSS or a font by its type or its name", () => {
  assert.equal(kindOf("script", "http://x/a.js"), "js");
  assert.equal(kindOf("stylesheet", "http://x/a.css"), "css");
  assert.equal(kindOf("font", "http://x/a.woff2"), "font");
  assert.equal(kindOf("image", "http://x/a.png"), undefined);
});

test("the static server stays inside its folder", () => {
  const dir = mkdtempSync(join(tmpdir(), "serve-"));
  try {
    mkdirSync(join(dir, "en"));
    writeFileSync(join(dir, "en/index.html"), "x");
    assert.equal(fileFor(dir, "/en/"), join(dir, "en/index.html"));
    assert.equal(fileFor(dir, "/../etc/passwd"), undefined);
    assert.equal(fileFor(dir, "/%00"), undefined);
    assert.equal(fileFor(dir, "/nope/"), undefined);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the same measurements give the same report text (no clock or random value in it)", () => {
  assert.equal(JSON.stringify(fixtureReport()), JSON.stringify(fixtureReport()));
  const source = readFileSync(new URL("../scorecard/run.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /Date\.now\(|new Date\(\)|Math\.random/);
});

test("where Lateen is behind is read from the numbers, and a tie is not behind", () => {
  const report = fixtureReport() as unknown as ScorecardReport;
  const behind = behindOf(report.sites);
  assert.ok(behind.some((entry) => entry.measure === "js"), "the fixture is behind on JavaScript");
  assert.ok(!behind.some((entry) => entry.measure === "findings"));
  assert.equal(behindOf(report.sites.filter((site) => site.name === "lateen")).length, 0);
  const lateen = report.sites.find((site) => site.name === "lateen");
  assert.ok(lateen !== undefined && totalsOf(lateen).nodes === 0);
});

test("the badge states Lateen's own row and never names another site", () => {
  const badge = badgeOf(fixtureReport() as unknown as ScorecardReport);
  assert.equal(badge.schemaVersion, 1);
  assert.match(badge.message, /0 axe findings · RTL 2\/2 · no-JS 1\/2/);
  assert.equal(badge.color, "yellow");
  assert.doesNotMatch(JSON.stringify(badge), /other/i);
  assert.throws(() => badgeOf(fixtureReport({ sites: ["other"] }) as unknown as ScorecardReport), /no Lateen row/);
});
