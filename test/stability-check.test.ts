import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { Ajv2020 } from "ajv/dist/2020.js";
import { checkSite, RULES, shippedApiReport, type ApiReport, type StabilityReport } from "../src/stability.ts";
import { rmSync, tempTree } from "./helpers/api-fixture.ts";

const schema = JSON.parse(readFileSync(new URL("../schema/stability-report.schema.json", import.meta.url), "utf8")) as object;
const validate = new Ajv2020({ strict: false }).compile(schema);

/** A small report with one of each level, so the fixtures do not move when the real map changes. */
const REPORT: ApiReport = {
  reportVersion: 1,
  package: "@velella/lateen",
  items: [
    { id: "option:known", kind: "option", name: "known", level: "stable" },
    { id: "option:known.child", kind: "option", name: "known.child", level: "stable" },
    { id: "option:lab", kind: "option", name: "lab", level: "experimental" },
    { id: "component:card", kind: "component", name: "card", level: "stable", overridable: true },
    { id: "prop:card.tone", kind: "prop", name: "card.tone", level: "stable" },
    { id: "prop:card.old", kind: "prop", name: "card.old", level: "stable", deprecated: { since: "0.2.6", removedIn: "0.2.7", replacement: "prop:card.tone" } },
    { id: "layout:doc", kind: "layout", name: "doc", level: "stable", overridable: true },
    { id: "layout:base", kind: "layout", name: "base", level: "internal", overridable: true },
    { id: "css-property:--color-x", kind: "css-property", name: "--color-x", level: "stable" },
    { id: "css-property:--shell-gap", kind: "css-property", name: "--shell-gap", level: "internal" },
  ],
};

function snapshot(dir: string): string {
  const hash = createHash("sha256");
  const walk = (folder: string): void => {
    for (const name of readdirSync(folder).sort()) {
      const path = join(folder, name);
      if (statSync(path).isDirectory()) walk(path);
      else hash.update(path).update(readFileSync(path));
    }
  };
  walk(dir);
  return hash.digest("hex");
}

function run(files: Record<string, string>, report: ApiReport = REPORT): StabilityReport {
  const dir = tempTree(files, "lateen-stability-");
  try {
    const before = snapshot(dir);
    const result = checkSite(dir, { report });
    assert.equal(snapshot(dir), before, "the checked site is not changed");
    assert.equal(validate(result), true, JSON.stringify(validate.errors));
    return result;
  } finally {
    rmSync(dir, { recursive: true });
  }
}

test("a clean site has no findings", () => {
  const result = run({
    "mizzen.yml": "theme:\n  options:\n    known:\n      child: 1\n",
    "index.md": "---\ntitle: Home\nlayout: doc\n---\n\n::card{tone=warm}\n",
  });
  assert.deepEqual(result.findings, []);
  assert.deepEqual(result.summary, { experimental: 0, deprecated: 0, internal: 0, unknown: 0 });
  assert.equal(result.reportVersion, 1);
  assert.equal(result.tool, "@velella/lateen/stability");
});

test("an experimental option is reported with its rule and key path", () => {
  const result = run({ "mizzen.yml": "theme:\n  options:\n    lab: true\n" });
  assert.equal(result.findings.length, 1);
  assert.equal(result.findings[0]?.rule, "TA-011");
  assert.equal(result.findings[0]?.item, "option:lab");
  assert.equal(result.findings[0]?.path, "theme.options.lab");
  assert.equal(result.summary.experimental, 1);
});

test("a deprecated prop is reported with its replacement, removal release and line, and fenced code is skipped", () => {
  const result = run({
    "mizzen.yml": "theme: {}\n",
    "guide.md": "---\ntitle: G\n---\n\n::card{old=1}\n\n```md\n::card{old=2}\n```\n",
  });
  assert.equal(result.findings.length, 1);
  assert.deepEqual(
    { rule: result.findings[0]?.rule, item: result.findings[0]?.item, line: result.findings[0]?.line, replacement: result.findings[0]?.replacement, removedIn: result.findings[0]?.removedIn },
    { rule: "TA-022", item: "prop:card.old", line: 5, replacement: "prop:card.tone", removedIn: "0.2.7" },
  );
  assert.match(result.findings[0]?.message ?? "", /will be removed in 0\.2\.7; use card\.tone instead/);
});

test("an internal override target and an unknown name are reported", () => {
  const result = run({
    "mizzen.yml": "theme:\n  options:\n    nope: 1\n  overrides:\n    layouts:\n      base: ./overrides/base.tsx\n    components:\n      ghost: ./overrides/ghost.tsx\n",
    "overrides/base.tsx": "export default () => null;\n",
    "overrides/base.css": "a { gap: var(--shell-gap); color: var(--color-x); }\n",
    "overrides/ghost.tsx": "export default () => null;\n",
  });
  const byRule = (rule: string): string[] => result.findings.filter((finding) => finding.rule === rule).map((finding) => finding.item);
  assert.deepEqual(byRule("TA-012").sort(), ["css-property:--shell-gap", "layout:base"]);
  assert.deepEqual(byRule("TA-032").sort(), ["component:ghost", "option:nope"]);
  assert.deepEqual(result.summary, { experimental: 0, deprecated: 0, internal: 2, unknown: 2 });
});

test("a folder without mizzen.yml is an error, not a clean result", () => {
  const dir = tempTree({ "index.md": "x\n" });
  try {
    assert.throws(() => checkSite(dir, { report: REPORT }), /No mizzen\.yml/);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("the specification states exactly the rules the checker reports", () => {
  const spec = readFileSync(new URL("../spec/theme-api/v1.md", import.meta.url), "utf8");
  const defined = [...spec.matchAll(/\*\*(TA-\d{3})\*\*/g)].map((match) => match[1]);
  assert.deepEqual([...new Set(defined)].sort(), RULES.map((rule) => rule.id).sort());
  assert.equal(new Set(RULES.map((rule) => rule.id)).size, RULES.length, "rule IDs are unique");
  assert.match(spec, /open specification/);
  assert.doesNotMatch(spec, /\bis a standard\b/i);
});

test("the docs site passes with the shipped report and uses no internal item", () => {
  const result = checkSite(new URL("../site", import.meta.url).pathname);
  assert.equal(validate(result), true, JSON.stringify(validate.errors));
  assert.deepEqual(result.findings.filter((finding) => finding.rule === "TA-012"), []);
  assert.ok(shippedApiReport().items.length > 100);
});
