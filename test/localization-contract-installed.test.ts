import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const root = fileURLToPath(new URL("../", import.meta.url));
const devDependencies = (JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { devDependencies: { "@types/node": string } }).devDependencies;
const typesNode = `@types/node@${devDependencies["@types/node"]}`;

test("a clean project runs passing and broken localization corpora from the installed public export", () => {
  const dir = mkdtempSync(join(tmpdir(), "lateen-localization-contract-installed-"));
  try {
    const packed = JSON.parse(execFileSync("npm", ["pack", "--json", "--pack-destination", dir], { cwd: root, encoding: "utf8" })) as Record<string, { filename: string }>;
    const tarball = Object.values(packed)[0];
    assert.ok(tarball, "npm pack names its tarball");
    writeFileSync(join(dir, "package.json"), '{"type":"module"}\n');
    execFileSync("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", typesNode, join(dir, tarball.filename)], { cwd: dir, encoding: "utf8" });
    writeFileSync(join(dir, "check.mjs"), `
      import { readFileSync } from "node:fs";
      import { localizationContractMarkdown, runLocalizationContract } from "@velella/lateen/conformance";
      const passUrl = new URL("./pass.json", import.meta.url);
      const brokenUrl = new URL("./broken.json", import.meta.url);
      const input = JSON.parse(readFileSync(passUrl, "utf8"));
      const brokenInput = JSON.parse(readFileSync(brokenUrl, "utf8"));
      const report = await runLocalizationContract(input);
      const broken = await runLocalizationContract(brokenInput);
      console.log(JSON.stringify({ status: report.status, summary: report.summary, markdown: localizationContractMarkdown(report), broken: { status: broken.status, checks: broken.checks } }));
    `);
    writeFileSync(join(dir, "pass.json"), readFileSync(join(root, "fixtures/localization-contract/pass/catalogs.json")));
    writeFileSync(join(dir, "broken.json"), readFileSync(join(root, "fixtures/localization-contract/fail/plural.json")));
    writeFileSync(join(dir, "check-types.mts"), `
      import { runLocalizationContract, type LocalizationContractInput, type LocalizationContractReport } from "@velella/lateen/conformance";
      const input: LocalizationContractInput = JSON.parse("{}");
      const report: LocalizationContractReport = await runLocalizationContract(input);
      console.log(report.status);
    `);
    execFileSync(join(root, "node_modules/.bin/tsc"), ["--noEmit", "--strict", "--skipLibCheck", "--module", "nodenext", "--moduleResolution", "nodenext", "--target", "esnext", "check-types.mts"], { cwd: dir, encoding: "utf8" });
    const result = JSON.parse(execFileSync(process.execPath, ["check.mjs"], { cwd: dir, encoding: "utf8" })) as {
      status: string;
      summary: { pass: number; fail: number; unknown: number };
      markdown: string;
      broken: { status: string; checks: { rule: string; status: string }[] };
    };
    assert.equal(result.status, "pass");
    assert.equal(result.summary.fail, 0);
    assert.equal(result.summary.unknown, 0);
    assert.match(result.markdown, /localization-contract\/v1/);
    assert.equal(result.broken.status, "fail");
    assert.equal(result.broken.checks.find((check) => check.rule === "LC-020")?.status, "fail");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
