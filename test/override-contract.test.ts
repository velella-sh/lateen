import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Ajv2020 } from "ajv/dist/2020.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const fixtureRoot = join(root, "fixtures", "override-contract");
const ruleIds = ["OC-001", "OC-002", "OC-010", "OC-020", "OC-021", "OC-022"];
const manifest = JSON.parse(readFileSync(join(fixtureRoot, "manifest.json"), "utf8")) as {
  version: number;
  pass: string;
  fail: Record<string, string>;
};
const schema = JSON.parse(readFileSync(join(root, "schema", "override-contract-report.schema.json"), "utf8")) as object;
const validate = new Ajv2020({ strict: false }).compile(schema);

async function check(siteRoot: string) {
  const { runOverrideContract } = await import("../src/conformance.ts");
  return runOverrideContract({ siteRoot, themeRoot: root });
}

function temporarySite(t: { after: (callback: () => void) => void }, config: string): string {
  const work = mkdtempSync(join(tmpdir(), "lateen-override-contract-"));
  t.after(() => rmSync(work, { recursive: true, force: true }));
  const site = join(work, "site");
  mkdirSync(join(site, "overrides"), { recursive: true });
  writeFileSync(join(site, "mizzen.yml"), config);
  return site;
}

test("the public conformance export exposes the override checker", async () => {
  const conformance = await import("../src/conformance.ts");
  assert.equal(typeof conformance.runOverrideContract, "function");
});

test("the installed-package entry point and public guide are documented", () => {
  const docs = readFileSync(join(root, "site", "override-contract.md"), "utf8");
  assert.match(docs, /permalink: \/override-contract\//);
  assert.match(docs, /@velella\/lateen\/conformance/);
  assert.match(docs, /runOverrideContract/);
  assert.match(docs, /overrideContractMarkdown/);
  assert.match(readFileSync(join(root, "docs", "overrides.md"), "utf8"), /spec\/override-contract\/v1\.md/);
});

test("a passing site conforms with component and layout overrides and no machine paths", async () => {
  const report = await check(join(fixtureRoot, "pass"));
  assert.equal(report.status, "pass");
  assert.equal(report.theme, "@velella/lateen");
  assert.equal(report.summary.fail, 0);
  assert.equal(report.summary.unknown, 0);
  assert.deepEqual(report.rules.map((rule) => rule.id), ruleIds);
  assert.equal(report.checks.filter((candidate) => candidate.rule === "OC-022").length, 2);
  assert.equal(validate(report), true, JSON.stringify(validate.errors));
  assert.doesNotMatch(JSON.stringify(report), new RegExp(root.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
});

test("the specification, report schema and fixtures freeze the same override rules", () => {
  const spec = readFileSync(join(root, "spec", "override-contract", "v1.md"), "utf8");
  const schema = JSON.parse(readFileSync(join(root, "schema", "override-contract-report.schema.json"), "utf8")) as {
    $id: string;
    properties: { profile: { const: string } };
  };
  const manifest = JSON.parse(readFileSync(join(fixtureRoot, "manifest.json"), "utf8")) as {
    version: number;
    pass: string;
    fail: Record<string, string>;
  };

  for (const id of ruleIds) assert.ok(spec.includes(`**${id}`), `the specification names ${id}`);
  assert.match(spec, /not a standard/i);
  assert.match(spec, /ThemeOverridesConfig/);
  assert.match(spec, /ReadinessStatus/);
  assert.equal(schema.$id, "https://velella.sh/lateen/schema/override-contract-report.schema.json");
  assert.equal(schema.properties.profile.const, "override-contract/v1");
  assert.equal(manifest.version, 1);
  assert.deepEqual(Object.keys(manifest.fail).sort(), [...ruleIds].sort());
  assert.ok(existsSync(join(fixtureRoot, manifest.pass, "mizzen.yml")));
  for (const [rule, path] of Object.entries(manifest.fail)) {
    const config = rule === "OC-002" ? "mizzen.yml.fixture" : "mizzen.yml";
    assert.ok(existsSync(join(fixtureRoot, path, config)), `${path} has a config`);
  }
});

for (const [rule, path] of Object.entries(manifest.fail)) {
  test(`${rule} fails its own conformance fixture with a clear diagnostic`, async (t) => {
    let site = join(fixtureRoot, path);
    if (rule === "OC-002") {
      const work = mkdtempSync(join(tmpdir(), "lateen-override-duplicate-"));
      t.after(() => rmSync(work, { recursive: true, force: true }));
      cpSync(site, work, { recursive: true });
      renameSync(join(work, "mizzen.yml.fixture"), join(work, "mizzen.yml"));
      site = work;
    }
    const report = await check(site);
    const result = report.checks.find((candidate) => candidate.rule === rule);
    assert.equal(result?.status, "fail", JSON.stringify(report.checks));
    assert.equal(result?.diagnostic, {
      "OC-001": "overrides.invalid-config",
      "OC-002": "overrides.invalid-config",
      "OC-010": "overrides.unknown-unit",
      "OC-020": "overrides.outside-site",
      "OC-021": "overrides.missing-file",
      "OC-022": "overrides.invalid-export",
    }[rule]);
    assert.match(result?.message ?? "", /theme\.overrides/);
    assert.equal(report.status, "fail");
    assert.equal(validate(report), true, JSON.stringify(validate.errors));
  });
}

test("invalid public roots reject before reading the site", async () => {
  const { runOverrideContract } = await import("../src/conformance.ts");
  await assert.rejects(() => runOverrideContract({ siteRoot: "", themeRoot: root }), /non-empty siteRoot/);
  await assert.rejects(() => runOverrideContract({ siteRoot: join(fixtureRoot, "pass"), themeRoot: "" }), /non-empty themeRoot/);
});

test("a symlink escape fails containment and is never imported", async (t) => {
  const site = temporarySite(t, `theme:\n  name: "@velella/lateen"\n  overrides:\n    components:\n      callout: overrides/callout.ts\n`);
  const outside = join(site, "..", "outside.ts");
  writeFileSync(outside, `import { writeFileSync } from "node:fs";\nwriteFileSync(new URL("./imported", import.meta.url), "yes");\nexport default () => "outside";\n`);
  symlinkSync(outside, join(site, "overrides", "callout.ts"));

  const report = await check(site);
  assert.equal(report.checks.find((candidate) => candidate.rule === "OC-020")?.status, "fail");
  assert.equal(report.checks.find((candidate) => candidate.rule === "OC-022")?.status, "unknown");
  assert.equal(existsSync(join(site, "..", "imported")), false);
});

test("a broken import is an invalid export without leaking an absolute path", async (t) => {
  const site = temporarySite(t, `theme:\n  name: "@velella/lateen"\n  overrides:\n    components:\n      callout: overrides/callout.ts\n`);
  writeFileSync(join(site, "overrides", "callout.ts"), 'import "./missing.ts";\nexport default () => "broken";\n');

  const report = await check(site);
  const result = report.checks.find((candidate) => candidate.rule === "OC-022");
  assert.equal(result?.status, "fail");
  assert.equal(result?.diagnostic, "overrides.invalid-export");
  assert.match(result?.message ?? "", /theme\.overrides\.components\.callout/);
  assert.doesNotMatch(JSON.stringify(report), new RegExp(site.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
});

test("Markdown escapes hostile values and rejects a stale report contract", async () => {
  const { overrideContractMarkdown } = await import("../src/conformance.ts");
  const report = await check(join(fixtureRoot, "pass"));
  const hostile = {
    ...report,
    checks: [{ ...report.checks[0]!, name: "x \\ | <SCRIPT>alert(1)</SCRIPT>\nnext", message: "bad | <script>\nvalue" }],
  };
  const markdown = overrideContractMarkdown(hostile);
  assert.doesNotMatch(markdown, /<script>/i);
  assert.ok(markdown.includes("x \\\\ \\|"));
  assert.doesNotMatch(markdown, /\nnext/);
  assert.match(markdown, /override-contract\/v1/);
  assert.throws(() => overrideContractMarkdown({ ...report, reportVersion: 2 } as unknown as Parameters<typeof overrideContractMarkdown>[0]), /unsupported override contract report/);
});
