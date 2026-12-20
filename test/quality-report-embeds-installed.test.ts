import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const root = fileURLToPath(new URL("../", import.meta.url));
const typesNode = `@types/node@${(JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { devDependencies: { "@types/node": string } }).devDependencies["@types/node"]}`;

test("a clean project creates JSON and SVG through the installed public export", () => {
  const dir = mkdtempSync(join(tmpdir(), "lateen-quality-report-embeds-installed-"));
  try {
    const packed = JSON.parse(execFileSync("npm", ["pack", "--json", "--pack-destination", dir], { cwd: root, encoding: "utf8" })) as Record<string, { filename: string }>;
    const tarball = Object.values(packed)[0];
    assert.ok(tarball, "npm pack names its tarball");
    writeFileSync(join(dir, "package.json"), '{"type":"module"}\n');
    const mizzen = `@velella/mizzen@${(JSON.parse(readFileSync(join(root, "node_modules/@velella/mizzen/package.json"), "utf8")) as { version: string }).version}`;
    execFileSync("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", mizzen, typesNode, join(dir, tarball.filename)], { cwd: dir, encoding: "utf8" });
    for (const name of ["report-set.json", "sources.json"]) {
      writeFileSync(join(dir, name), readFileSync(join(root, "fixtures/quality-report-embeds", name)));
    }
    writeFileSync(join(dir, "health-report-set.json"), readFileSync(join(root, "fixtures/docs-health-dashboard/report-set.json")));
    writeFileSync(join(dir, "check.mjs"), `
      import { readFileSync } from "node:fs";
      import { runPublicReportProfile, createDocsHealthDashboard, docsHealthDashboardJson } from "@velella/lateen/conformance";
      import { createQualityReportEmbed, qualityReportEmbedJson, qualityReportEmbedSvg } from "@velella/lateen/quality-report-embeds";
      const reportSet = JSON.parse(readFileSync("./report-set.json", "utf8"));
      const metrics = JSON.parse(readFileSync("./sources.json", "utf8"));
      const options = { scope: "docs-en", revision: "0123abcd", checks: ["a11y", "performance", "reader", "bidi"], asOf: "2026-12-08", maxAgeDays: 14 };
      const report = await runPublicReportProfile({ report: reportSet, ...options });
      const links = { json: "https://docs.example.test/quality.json", svg: "https://docs.example.test/quality.svg" };
      const artifact = createQualityReportEmbed({ report, run: "current", metrics, links });
      const missingSet = structuredClone(reportSet);
      missingSet.runs[0].checks = missingSet.runs[0].checks.filter((check) => check.id !== "bidi");
      const missingReport = await runPublicReportProfile({ report: missingSet, ...options });
      const missing = createQualityReportEmbed({ report: missingReport, run: "current", metrics, links });
      const health = await createDocsHealthDashboard({ report: JSON.parse(readFileSync("health-report-set.json", "utf8")), scope: "docs-en", revision: "0123abcd", source: "https://example.test/0123abcd/report-set.json", json: "https://example.test/0123abcd/dashboard.json" });
      console.log(JSON.stringify({ artifact, json: qualityReportEmbedJson(artifact), svg: qualityReportEmbedSvg(artifact), badge: qualityReportEmbedSvg(artifact, { format: "badge" }), missing, health: docsHealthDashboardJson(health) }));
    `);
    writeFileSync(join(dir, "check-types.mts"), `
      import { createQualityReportEmbed, type QualityReportEmbed, type QualityReportMetricSource } from "@velella/lateen/quality-report-embeds";
      import { createDocsHealthDashboard, type DocsHealthDashboard, type PublicReportProfileReport } from "@velella/lateen/conformance";
      declare const report: PublicReportProfileReport;
      declare const metrics: readonly QualityReportMetricSource[];
      const artifact: QualityReportEmbed = createQualityReportEmbed({ report, run: "current", metrics, links: { json: "https://example.test/a.json", svg: "https://example.test/a.svg" } });
      console.log(artifact.status);
      const health: DocsHealthDashboard = await createDocsHealthDashboard({ report: {}, scope: "docs-en", revision: "0123abcd", source: "https://example.test/0123abcd/report-set.json", json: "https://example.test/0123abcd/dashboard.json" });
      console.log(health.status);
    `);
    execFileSync(join(root, "node_modules/.bin/tsc"), ["--noEmit", "--strict", "--skipLibCheck", "--module", "nodenext", "--moduleResolution", "nodenext", "--target", "esnext", "check-types.mts"], { cwd: dir, stdio: "inherit" });
    const result = JSON.parse(execFileSync(process.execPath, ["check.mjs"], { cwd: dir, encoding: "utf8" })) as {
      artifact: { status: string };
      json: string;
      svg: string;
      badge: string;
      missing: { status: string; summary: { pass: number } };
      health: string;
    };
    assert.equal(result.artifact.status, "pass");
    assert.equal(JSON.parse(result.json).status, "pass");
    assert.match(result.svg, /Measurement method/);
    assert.match(result.badge, /4 \/ 4 passing/);
    assert.equal(result.missing.status, "unknown");
    assert.equal(result.missing.summary.pass, 3);
    assert.equal(JSON.parse(result.health).status, "fail");
    assert.equal(JSON.parse(result.health).cards.length, 5);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
