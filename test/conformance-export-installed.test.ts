import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { chromium } from "playwright";

const root = fileURLToPath(new URL("../", import.meta.url));
const packageJson = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
  devDependencies: { "@types/node": string; playwright: string };
};
const typesNode = `@types/node@${packageJson.devDependencies["@types/node"]}`;
const playwright = `playwright@${packageJson.devDependencies.playwright}`;
const hasChromium = await chromium.launch().then(async (browser) => {
  await browser.close();
  return true;
}).catch(() => false);

test("a clean installed project reports no browser as not-run and runs every suite through one public export", async () => {
  const dir = mkdtempSync(join(tmpdir(), "lateen-conformance-export-installed-"));
  try {
    const packed = JSON.parse(execFileSync("npm", ["pack", "--json", "--pack-destination", dir], { cwd: root, encoding: "utf8" })) as Record<string, { filename: string }>;
    const tarball = Object.values(packed)[0];
    assert.ok(tarball, "npm pack names its tarball");
    writeFileSync(join(dir, "package.json"), '{"type":"module"}\n');
    const mizzen = `@velella/mizzen@${(JSON.parse(readFileSync(join(root, "node_modules/@velella/mizzen/package.json"), "utf8")) as { version: string }).version}`;
    execFileSync("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", mizzen, typesNode, join(dir, tarball.filename)], { cwd: dir, encoding: "utf8" });
    mkdirSync(join(dir, "site"), { recursive: true });
    copyFileSync(join(root, "fixtures/conformance-export/page.html"), join(dir, "site/index.html"));
    writeFileSync(join(dir, "input.mjs"), `
      import { readFileSync } from "node:fs";
      const html = readFileSync("./site/index.html", "utf8");
      export const input = {
        reader: { pages: [{ name: "independent", html }] },
        bidi: { pages: [{ name: "independent", html }] },
        visual: {
          site: "./site",
          pages: [{ name: "home", path: "/", direction: "rtl", scheme: "light", javaScript: false }],
          baselines: "./baselines",
          out: "./out",
          update: true,
        },
      };
    `);
    writeFileSync(join(dir, "without-browser.mjs"), `
      import { runConformance } from "@velella/lateen/conformance";
      import { input } from "./input.mjs";
      const result = await runConformance(input);
      console.log(JSON.stringify(result));
    `);
    const unavailable = JSON.parse(execFileSync(process.execPath, ["without-browser.mjs"], { cwd: dir, encoding: "utf8" })) as {
      report: { status: string; summary: Record<string, number>; suites: { status: string; report?: unknown }[] };
      markdown: string;
    };
    assert.equal(unavailable.report.status, "not-run");
    assert.deepEqual(unavailable.report.summary, { pass: 0, fail: 0, unknown: 0, "not-run": 3 });
    assert.ok(unavailable.report.suites.every((suite) => suite.status === "not-run" && suite.report === undefined));
    assert.match(unavailable.markdown, /not-run/);

    if (!hasChromium) return;
    execFileSync("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", playwright], { cwd: dir, encoding: "utf8" });
    writeFileSync(join(dir, "check.mjs"), `
      import { conformanceMarkdown, runConformance } from "@velella/lateen/conformance";
      import { input } from "./input.mjs";
      const result = await runConformance(input);
      console.log(JSON.stringify({ ...result, markdownMatches: result.markdown === conformanceMarkdown(result.report) }));
    `);
    writeFileSync(join(dir, "check-types.mts"), `
      import { runConformance, type ConformanceInput, type ConformanceReport } from "@velella/lateen/conformance";
      declare const input: ConformanceInput;
      const result = await runConformance(input, { browser: null });
      const report: ConformanceReport = result.report;
      console.log(report.status);
    `);
    execFileSync(join(root, "node_modules/.bin/tsc"), ["--noEmit", "--strict", "--skipLibCheck", "--types", "node", "--module", "nodenext", "--moduleResolution", "nodenext", "--target", "esnext", "check-types.mts"], { cwd: dir, encoding: "utf8" });
    const result = JSON.parse(execFileSync(process.execPath, ["check.mjs"], { cwd: dir, encoding: "utf8" })) as {
      report: { status: string; summary: Record<string, number>; suites: { profile: string; status: string }[] };
      markdown: string;
      markdownMatches: boolean;
    };
    assert.equal(result.report.status, "pass", JSON.stringify(result.report.suites));
    assert.deepEqual(result.report.summary, { pass: 3, fail: 0, unknown: 0, "not-run": 0 });
    assert.deepEqual(result.report.suites.map((suite) => suite.profile), ["reader-profile/v1", "bidi-profile/v1", "visual-regression-contract/v1"]);
    assert.equal(result.markdownMatches, true);
    for (const profile of ["reader-profile/v1", "bidi-profile/v1", "visual-regression-contract/v1"]) assert.match(result.markdown, new RegExp(profile));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
