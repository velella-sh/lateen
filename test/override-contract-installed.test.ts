import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const root = fileURLToPath(new URL("../", import.meta.url));
const typesNode = `@types/node@${(JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { devDependencies: { "@types/node": string } }).devDependencies["@types/node"]}`;

test("an installed package checks and builds an external site's overrides", () => {
  const dir = mkdtempSync(join(tmpdir(), "lateen-override-contract-installed-"));
  try {
    const packed = JSON.parse(execFileSync("npm", ["pack", "--json", "--pack-destination", dir], { cwd: root, encoding: "utf8" })) as Record<string, { filename: string }>;
    const tarball = Object.values(packed)[0];
    assert.ok(tarball, "npm pack names its tarball");
    writeFileSync(join(dir, "package.json"), '{"type":"module"}\n');
    const mizzen = `@velella/mizzen@${(JSON.parse(readFileSync(join(root, "node_modules/@velella/mizzen/package.json"), "utf8")) as { version: string }).version}`;
    execFileSync("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", mizzen, typesNode, join(dir, tarball.filename)], { cwd: dir, encoding: "utf8" });
    cpSync(join(root, "test/overrides/fixtures/site"), join(dir, "site"), { recursive: true });
    writeFileSync(join(dir, "check.mjs"), `
      import { fileURLToPath } from "node:url";
      import { overrideContractMarkdown, runOverrideContract } from "@velella/lateen/conformance";
      const siteRoot = fileURLToPath(new URL("./site", import.meta.url));
      const themeRoot = fileURLToPath(new URL("./node_modules/@velella/lateen", import.meta.url));
      const report = await runOverrideContract({ siteRoot, themeRoot });
      console.log(JSON.stringify({ report, markdown: overrideContractMarkdown(report) }));
    `);
    writeFileSync(join(dir, "check-types.mts"), `
      import { runOverrideContract, type OverrideContractReport } from "@velella/lateen/conformance";
      const report: OverrideContractReport = await runOverrideContract({ siteRoot: "site", themeRoot: "theme" });
      console.log(report.status);
    `);
    execFileSync(join(root, "node_modules/.bin/tsc"), ["--noEmit", "--strict", "--skipLibCheck", "--module", "nodenext", "--moduleResolution", "nodenext", "--target", "esnext", "check-types.mts"], { cwd: dir, encoding: "utf8" });
    const result = JSON.parse(execFileSync(process.execPath, ["check.mjs"], { cwd: dir, encoding: "utf8" })) as {
      report: { status: string; summary: { pass: number; fail: number; unknown: number } };
      markdown: string;
    };
    assert.equal(result.report.status, "pass");
    assert.deepEqual(result.report.summary, { pass: 10, fail: 0, unknown: 0 });
    assert.match(result.markdown, /override-contract\/v1/);

    execFileSync(join(dir, "node_modules/.bin/mizzen"), ["build", "site", "--out", "dist"], { cwd: dir, encoding: "utf8" });
    const index = readFileSync(join(dir, "dist", "index.html"), "utf8");
    const related = readFileSync(join(dir, "dist", "related", "index.html"), "utf8");
    assert.match(index, /class="site-shell"/);
    assert.match(index, /class="callout callout-note"/, "an unlisted component keeps the theme implementation");
    assert.match(related, /class="related-guides"/);
    assert.doesNotMatch(related, /related-guides-more/, "a listed component uses the site implementation");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
