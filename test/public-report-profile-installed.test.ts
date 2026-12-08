import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const root = fileURLToPath(new URL("../", import.meta.url));
const typesNode = `@types/node@${(JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { devDependencies: { "@types/node": string } }).devDependencies["@types/node"]}`;

test("a clean project validates an independent ReportSet through the installed public export", () => {
  const dir = mkdtempSync(join(tmpdir(), "lateen-public-report-profile-installed-"));
  try {
    const packed = JSON.parse(execFileSync("npm", ["pack", "--json", "--pack-destination", dir], { cwd: root, encoding: "utf8" })) as Record<string, { filename: string }>;
    const tarball = Object.values(packed)[0];
    assert.ok(tarball, "npm pack names its tarball");
    writeFileSync(join(dir, "package.json"), '{"type":"module"}\n');
    const mizzen = `@velella/mizzen@${(JSON.parse(readFileSync(join(root, "node_modules/@velella/mizzen/package.json"), "utf8")) as { version: string }).version}`;
    execFileSync("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", mizzen, typesNode, join(dir, tarball.filename)], { cwd: dir, encoding: "utf8" });
    writeFileSync(join(dir, "report.json"), readFileSync(join(root, "fixtures/public-report-profile/pass.json")));
    writeFileSync(join(dir, "check.mjs"), `
      import { readFileSync } from "node:fs";
      import { publicReportProfileMarkdown, runPublicReportProfile } from "@velella/lateen/conformance";
      const input = {
        report: JSON.parse(readFileSync("./report.json", "utf8")),
        scope: "docs-en",
        revision: "0123abcd",
        checks: ["links", "headings", "print"],
        notApplicable: ["print"],
        asOf: "2026-12-08",
        maxAgeDays: 14,
      };
      const report = await runPublicReportProfile(input);
      const withoutEvidence = structuredClone(input);
      delete withoutEvidence.report.runs[0].evidence;
      const unknown = await runPublicReportProfile(withoutEvidence);
      console.log(JSON.stringify({ report, markdown: publicReportProfileMarkdown(report), unknown }));
    `);
    writeFileSync(join(dir, "check-types.mts"), `
      import { runPublicReportProfile, type PublicReportProfileReport } from "@velella/lateen/conformance";
      const report: PublicReportProfileReport = await runPublicReportProfile({ report: {}, scope: "docs", checks: ["links"] });
      console.log(report.status);
    `);
    execFileSync(join(root, "node_modules/.bin/tsc"), ["--noEmit", "--strict", "--skipLibCheck", "--module", "nodenext", "--moduleResolution", "nodenext", "--target", "esnext", "check-types.mts"], { cwd: dir, encoding: "utf8" });
    const result = JSON.parse(execFileSync(process.execPath, ["check.mjs"], { cwd: dir, encoding: "utf8" })) as {
      report: { status: string; summary: Record<string, number> };
      markdown: string;
      unknown: { status: string; summary: Record<string, number> };
    };
    assert.equal(result.report.status, "pass");
    assert.deepEqual(result.report.summary, { pass: 2, fail: 0, unknown: 0, "not-run": 0, stale: 0, "not-applicable": 1 });
    assert.match(result.markdown, /public-report-profile\/v1/);
    assert.equal(result.unknown.status, "unknown");
    assert.equal(result.unknown.summary.pass, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
