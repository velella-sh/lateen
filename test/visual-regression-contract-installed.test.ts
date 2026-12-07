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

test("an installed package records and diffs an independent site's visual contract", {
  skip: hasChromium ? false : "Chromium is not installed; the CI smoke job runs this acceptance with its pinned browser",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "lateen-visual-contract-installed-"));
  try {
    const packed = JSON.parse(execFileSync("npm", ["pack", "--json", "--pack-destination", dir], { cwd: root, encoding: "utf8" })) as Record<string, { filename: string }>;
    const tarball = Object.values(packed)[0];
    assert.ok(tarball, "npm pack names its tarball");
    writeFileSync(join(dir, "package.json"), '{"type":"module"}\n');
    const mizzen = `@velella/mizzen@${(JSON.parse(readFileSync(join(root, "node_modules/@velella/mizzen/package.json"), "utf8")) as { version: string }).version}`;
    execFileSync("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", mizzen, playwright, typesNode, join(dir, tarball.filename)], { cwd: dir, encoding: "utf8" });

    const site = join(dir, "site");
    mkdirSync(site, { recursive: true });
    copyFileSync(join(root, "fonts/manrope/manrope-latin-400-normal.woff2"), join(site, "font.woff2"));
    const original = `<!doctype html><html><head><meta charset="utf-8"><style>
      @font-face{font-family:InstalledContract;src:url('/font.woff2') format('woff2');font-display:block}
      body{margin:0;font:16px InstalledContract}main{padding:24px}.block{height:120px;background:#36c}
    </style></head><body><main><h1>Installed package</h1><div class="block"></div></main></body></html>`;
    writeFileSync(join(site, "index.html"), original);
    writeFileSync(join(dir, "check.mjs"), `
      import { readFileSync, writeFileSync } from "node:fs";
      import { fileURLToPath } from "node:url";
      import { visualCheck, visualRegressionMarkdown } from "@velella/lateen/visual";
      const at = (path) => fileURLToPath(new URL(path, import.meta.url));
      const options = { site: at("./site"), pages: [{ name: "home", path: "/", direction: "ltr", scheme: "light" }], baselines: at("./baselines"), out: at("./out") };
      const updated = await visualCheck({ ...options, update: true });
      const passed = await visualCheck(options);
      const home = at("./site/index.html");
      writeFileSync(home, readFileSync(home, "utf8").replace("#36c", "#c33"));
      const failed = await visualCheck(options);
      const changed = failed.report.cases[0];
      console.log(JSON.stringify({
        updated: updated.report.summary,
        passed: passed.report.summary,
        status: failed.report.status,
        changedStatus: changed.status,
        changedShare: changed.changedShare,
        artifacts: changed.artifacts,
        environment: failed.report.environment,
        fonts: changed.fonts,
        markdownMatches: failed.markdown === visualRegressionMarkdown(failed.report),
        siteUnchangedExceptFixture: !JSON.stringify(failed.report).includes(at("./")),
      }));
    `);
    writeFileSync(join(dir, "check-types.mts"), `
      import { visualCheck, visualRegressionMarkdown, type VisualRegressionReport } from "@velella/lateen/visual";
      const result = await visualCheck({ site: "dist", pages: [{ name: "home", path: "/", viewport: { width: 320, height: 900 }, direction: "rtl", scheme: "dark", javaScript: false }], baselines: "baselines" });
      const report: VisualRegressionReport = result.report;
      console.log(visualRegressionMarkdown(report));
    `);
    execFileSync(join(root, "node_modules/.bin/tsc"), ["--noEmit", "--strict", "--skipLibCheck", "--types", "node", "--module", "nodenext", "--moduleResolution", "nodenext", "--target", "esnext", "check-types.mts"], { cwd: dir, encoding: "utf8" });
    const result = JSON.parse(execFileSync(process.execPath, ["check.mjs"], { cwd: dir, encoding: "utf8" })) as {
      updated: { updated: number };
      passed: { pass: number };
      status: string;
      changedStatus: string;
      changedShare: number;
      artifacts: { kind: string; path: string }[];
      environment: { browser: string; browserVersion: string; playwrightVersion: string };
      fonts: string[];
      markdownMatches: boolean;
      siteUnchangedExceptFixture: boolean;
    };
    assert.equal(result.updated.updated, 1);
    assert.equal(result.passed.pass, 1);
    assert.equal(result.status, "fail");
    assert.equal(result.changedStatus, "fail");
    assert.ok(result.changedShare > 0);
    assert.ok(result.artifacts.some((artifact) => artifact.kind === "diff"));
    assert.ok(result.artifacts.some((artifact) => artifact.kind === "side-by-side"));
    assert.equal(result.environment.browser, "chromium");
    assert.ok(result.environment.browserVersion.length > 0);
    assert.equal(result.environment.playwrightVersion, packageJson.devDependencies.playwright);
    assert.ok(result.fonts.includes("InstalledContract"));
    assert.equal(result.markdownMatches, true);
    assert.equal(result.siteUnchangedExceptFixture, true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
