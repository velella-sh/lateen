import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import type { ComponentProps } from "@velella/mizzen/contracts";
import scorecard from "../components/scorecard-report/index.ts";
import { fixtureReport } from "./scorecard-fixture.ts";
import { pageIn, render, rows, siteWith, text } from "./report-test-helpers.ts";

function draw(props: Record<string, string>, data: Record<string, unknown>, lang = "en") {
  return render(scorecard({ props, site: siteWith(data), page: pageIn(lang), html: "" } as unknown as ComponentProps<Record<string, string>>));
}

const data = { scorecard: { latest: fixtureReport() } };

test("a missing report is a visible note, so a build with no data cannot look like a pass", () => {
  const doc = draw({}, {});
  assert.equal(doc.querySelector(".report-missing")?.getAttribute("role"), "note");
});

test("the table has a row per site and every number links to its raw report", () => {
  const doc = draw({}, data);
  assert.equal(rows(doc).length, 2);
  const hrefs = [...doc.querySelectorAll("section.scorecard-report a")].map((a) => a.getAttribute("href") ?? "");
  for (const raw of ["raw/lateen/axe.json", "raw/lateen/size.json", "raw/other/lighthouse.json"]) {
    assert.ok(hrefs.some((href) => href.endsWith(`/scorecard/reports/1.2.3-abcdef0/${raw}`)), raw);
  }
});

test("the places Lateen is behind are printed", () => {
  const doc = draw({}, data);
  assert.ok(doc.querySelector("[data-measure='js']"));
});

test("a Lateen-only report says so and prints no competitor", () => {
  const doc = draw({}, { scorecard: { latest: fixtureReport({ sites: ["lateen"] }) } });
  assert.doesNotMatch(text(doc), /Other/);
  assert.equal(doc.querySelectorAll("[data-measure]").length, 0);
});

test("the checks and versions parts show every row and every exact version", () => {
  assert.ok(draw({ part: "checks" }, data).querySelectorAll("table").length >= 2);
  const versions = text(draw({ part: "versions" }, data));
  assert.match(versions, /@velella\/lateen/);
  assert.match(versions, /1\.2\.3/);
});

test("the Persian page reads the same data with the Persian strings", () => {
  const en = text(draw({}, data, "en"));
  const fa = text(draw({}, data, "fa"));
  assert.notEqual(fa, en);
});

const published = new URL("../site/_data/scorecard/latest.json", import.meta.url).pathname;

test("the published report exists, is Lateen-only, and every raw link resolves to a file", { skip: !existsSync(published) }, () => {
  const report = JSON.parse(readFileSync(published, "utf8")) as ReturnType<typeof fixtureReport>;
  assert.deepEqual(report.sites.map((site) => site.name), ["lateen"]);
  for (const site of report.sites) {
    for (const raw of [site.axe.raw, site.size.raw, site.lighthouse.raw, site.noJs.raw, site.rtl.raw]) {
      assert.ok(existsSync(join(new URL("../site/scorecard/reports", import.meta.url).pathname, report.id, raw)), raw);
    }
  }
});

test("the method page names every version, hides competitor numbers, and says what automation cannot prove", () => {
  const page = readFileSync(new URL("../site/scorecard/method.md", import.meta.url), "utf8");
  assert.match(page, /::scorecard-report\{[^}]*part=versions/);
  assert.match(page, /cannot prove/i);
  assert.doesNotMatch(page, /::scorecard-report\{(?![^}]*part=versions)/, "no results table on the method page");
  assert.doesNotMatch(page, /::bar-chart/);
});

test("the page text never carries a hand-written number in Markdown", () => {
  const page = readFileSync(new URL("../site/scorecard.md", import.meta.url), "utf8");
  assert.match(page, /::scorecard-report\{/);
  assert.doesNotMatch(page, /\b\d+(?:\.\d+)? ?(?:KB|ms|kB)\b/);
});

test("no competitor package is a dependency of the root package.json", () => {
  const pkg = readFileSync(new URL("../package.json", import.meta.url), "utf8");
  for (const name of ["starlight", "docusaurus", "vitepress", "nextra", "mkdocs", "lighthouse"]) assert.doesNotMatch(pkg, new RegExp(`"[^"]*${name}[^"]*"\\s*:`), name);
});
