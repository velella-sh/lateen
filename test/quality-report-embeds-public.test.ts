import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { parseQualityReportEmbed, qualityReportEmbedJson, qualityReportEmbedSvg } from "../src/quality-report-embeds.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (path: string): string => readFileSync(join(root, path), "utf8");

test("the public export, specification and deterministic static artifacts agree", async () => {
  const pkg = JSON.parse(read("package.json")) as { exports: Record<string, unknown>; scripts: Record<string, string> };
  assert.deepEqual(pkg.exports["./quality-report-embeds"], { types: "./dist/src/quality-report-embeds.d.ts", default: "./dist/quality-report-embeds.js" });
  assert.equal(pkg.scripts["quality:embeds"], "node scripts/quality-report-embeds.ts --write");
  const spec = read("spec/quality-report-embeds/v1.md");
  assert.ok(existsSync(join(root, "components/quality-report-embeds/style.css")), "the component styles ship as its page-gated sidecar");
  assert.doesNotMatch(read("styles/src/ui.css"), /quality-report-embeds/, "the global stylesheet does not carry the component");
  for (const rule of ["QRE-001", "QRE-010", "QRE-020", "QRE-030", "QRE-040"]) assert.match(spec, new RegExp(rule));
  for (const path of [
    "site/quality-report-embeds/card.json",
    "site/quality-report-embeds/card.svg",
    "site/quality-report-embeds/badge.svg",
    "site/quality-report-embeds/report-set.json",
    "site/_data/quality-report.json",
    "site/_data/quality-report-fail.json",
    "site/_data/quality-report-stale.json",
  ]) assert.ok(existsSync(join(root, path)), `${path} exists`);

  const artifact = parseQualityReportEmbed(JSON.parse(read("site/quality-report-embeds/card.json")));
  assert.ok(artifact);
  assert.equal(artifact.status, "pass");
  assert.equal(read("site/quality-report-embeds/card.json"), qualityReportEmbedJson(artifact));
  assert.equal(read("site/quality-report-embeds/card.svg"), qualityReportEmbedSvg(artifact));
  assert.equal(read("site/quality-report-embeds/badge.svg"), qualityReportEmbedSvg(artifact, { format: "badge" }));
  assert.deepEqual(JSON.parse(read("site/_data/quality-report.json")), artifact);
  assert.equal(parseQualityReportEmbed(JSON.parse(read("site/_data/quality-report-fail.json")))?.status, "fail");
  assert.equal(parseQualityReportEmbed(JSON.parse(read("site/_data/quality-report-stale.json")))?.status, "unknown");

  const { qualityReportEmbedFiles } = await import("../scripts/quality-report-embeds.ts");
  const generated = await qualityReportEmbedFiles();
  for (const [path, content] of Object.entries(generated)) assert.equal(read(path), content, `${path} is up to date`);
});

test("the real docs route renders the card, badges and downloadable artifacts without JavaScript", () => {
  const out = mkdtempSync(join(tmpdir(), "lateen-quality-report-embeds-site-"));
  try {
    execFileSync(join(root, "node_modules/.bin/mizzen"), ["build", "site", "--theme", ".", "--out", out], { cwd: root, encoding: "utf8" });
    const page = new JSDOM(readFileSync(join(out, "quality-report-embeds/index.html"), "utf8"));
    const doc = page.window.document;
    assert.ok(doc.querySelector("section.quality-report-card[data-status=pass]"));
    assert.equal(doc.querySelectorAll("a.quality-report-badge").length, 3);
    assert.ok(doc.querySelector("[data-metric=bidi] a[href='https://velella.sh/lateen/bidi-profile/']"));
    assert.ok(doc.querySelector("a[href='https://velella.sh/lateen/quality-report-embeds/card.json']"));
    assert.equal(doc.querySelector(".quality-report-card script, .quality-report-card img"), null);
    assert.match(doc.body.textContent ?? "", /4 \/ 4 passing/);
    assert.doesNotMatch(doc.body.textContent ?? "", /quality_report_/);
    assert.doesNotMatch(doc.body.innerHTML, /This is a design preview/);
    const ordinary = new JSDOM(readFileSync(join(out, "components/index.html"), "utf8")).window.document;
    const stylesheets = (document: Document) => [...document.querySelectorAll("link[rel=stylesheet]")].map((link) => link.getAttribute("href"));
    const ordinaryStyles = new Set(stylesheets(ordinary));
    assert.ok(stylesheets(doc).some((href) => !ordinaryStyles.has(href)), "the quality page loads its component sidecar");
    assert.doesNotMatch(ordinary.body.innerHTML, /quality-report-card/, "an ordinary page renders no quality component");
    for (const path of ["card.json", "card.svg", "badge.svg", "report-set.json", "fail.json", "stale.json"]) {
      assert.ok(existsSync(join(out, "quality-report-embeds", path)), path);
    }
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
