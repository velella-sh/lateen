import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { chromium } from "playwright";

const root = fileURLToPath(new URL("../", import.meta.url));
const devDependencies = (JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { devDependencies: { playwright: string; "@types/node": string } }).devDependencies;
const playwright = `playwright@${devDependencies.playwright}`;
const typesNode = `@types/node@${devDependencies["@types/node"]}`;
const hasChromium = await chromium.launch().then(async (browser) => {
  await browser.close();
  return true;
}).catch(() => false);
const skip = hasChromium ? false : "Chromium is not installed (npx playwright install chromium)";

test("a clean project runs the Persian, Arabic and Hebrew corpus from the installed public export", { skip }, () => {
  const dir = mkdtempSync(join(tmpdir(), "lateen-bidi-profile-installed-"));
  try {
    const packed = JSON.parse(execFileSync("npm", ["pack", "--json", "--pack-destination", dir], { cwd: root, encoding: "utf8" })) as Record<string, { filename: string }>;
    const tarball = Object.values(packed)[0];
    assert.ok(tarball, "npm pack names its tarball");
    writeFileSync(join(dir, "package.json"), '{"type":"module"}\n');
    execFileSync("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", playwright, typesNode, join(dir, tarball.filename)], { cwd: dir, encoding: "utf8" });
    writeFileSync(join(dir, "check.mjs"), `
      import { readFileSync } from "node:fs";
      import { bidiProfileMarkdown, runBidiProfile } from "@velella/lateen/conformance";
      const pages = ["fa", "ar", "he"].map((name) => ({ name, html: readFileSync(new URL("./" + name + ".html", import.meta.url), "utf8") }));
      const report = await runBidiProfile({ pages });
      const broken = await runBidiProfile({ pages: [{ name: "broken", html: readFileSync(new URL("./broken.html", import.meta.url), "utf8") }] });
      console.log(JSON.stringify({ status: report.status, summary: report.summary, checks: report.pages.flatMap((page) => page.checks), markdown: bidiProfileMarkdown(report), broken: { status: broken.status, checks: broken.pages[0].checks } }));
    `);
    for (const language of ["fa", "ar", "he"]) {
      writeFileSync(join(dir, `${language}.html`), readFileSync(join(root, `fixtures/bidi-profile/pass/${language}.html`)));
    }
    writeFileSync(join(dir, "broken.html"), readFileSync(join(root, "fixtures/bidi-profile/fail/mixed-text.html")));
    writeFileSync(join(dir, "check-types.mts"), `
      import { runBidiProfile, type BidiProfileReport } from "@velella/lateen/conformance";
      const report: BidiProfileReport = await runBidiProfile({ pages: [{ name: "typed", html: "plain" }] }, { browser: null });
      console.log(report.status);
    `);
    execFileSync(join(root, "node_modules/.bin/tsc"), ["--noEmit", "--strict", "--skipLibCheck", "--module", "nodenext", "--moduleResolution", "nodenext", "--target", "esnext", "check-types.mts"], { cwd: dir, encoding: "utf8" });
    const result = JSON.parse(execFileSync(process.execPath, ["check.mjs"], { cwd: dir, encoding: "utf8" })) as {
      status: string;
      summary: { pass: number; fail: number; unknown: number };
      markdown: string;
      checks: { rule: string; status: string; message: string }[];
      broken: { status: string; checks: { rule: string; status: string; message: string }[] };
    };
    assert.equal(result.status, "pass", JSON.stringify(result.checks));
    assert.deepEqual(result.summary, { pass: 27, fail: 0, unknown: 0 });
    assert.match(result.markdown, /bidi-profile\/v1/);
    assert.equal(result.broken.status, "fail");
    assert.equal(result.broken.checks.find((check) => check.rule === "BP-050")?.status, "fail");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
