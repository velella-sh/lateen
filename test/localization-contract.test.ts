import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Ajv2020 } from "ajv/dist/2020.js";

type Status = "pass" | "fail" | "unknown";
type Check = { rule: string; subject: string; status: Status; message: string };
type Report = {
  reportVersion: 1;
  profile: "localization-contract/v1";
  tool: "@velella/lateen/conformance";
  status: Status;
  summary: { pass: number; fail: number; unknown: number };
  rules: { id: string; title: string; method: string }[];
  checks: Check[];
};
type Input = {
  catalogs: { locale: string; messages: Record<string, string> }[];
  cases: {
    name: string;
    locale: string;
    key: string;
    count?: number;
    values?: Record<string, string | number>;
    expected: { text: string; plural?: string; direction: string };
  }[];
  authorStrings?: {
    name: string;
    requestedLocale: string;
    contentLocale: string;
    sourceText: string;
    text: string;
    direction: string;
    fallback: boolean;
  }[];
};
type LocalizationModule = {
  LOCALIZATION_CONTRACT_RULES: readonly Report["rules"][number][];
  runLocalizationContract: (input: Input) => Promise<Report>;
  localizationContractMarkdown: (report: Report) => string;
};

const { LOCALIZATION_CONTRACT_RULES, localizationContractMarkdown, runLocalizationContract } = await import("../src/conformance.ts") as unknown as LocalizationModule;
const fixture = (name: string): string => readFileSync(new URL(`../fixtures/localization-contract/${name}`, import.meta.url), "utf8");
const manifest = JSON.parse(fixture("manifest.json")) as { version: 1; pass: string; fail: Record<string, string> };
const passing = JSON.parse(fixture(manifest.pass)) as Input;
const schema = JSON.parse(readFileSync(new URL("../schema/localization-contract-report.schema.json", import.meta.url), "utf8")) as object;
const validate = new Ajv2020({ strict: false }).compile(schema);
const clone = (): Input => structuredClone(passing);
const statuses = (report: Report, rule: string): Status[] => report.checks.filter((check) => check.rule === rule).map((check) => check.status);

test("the public conformance export, docs and stable API expose the localization checker", async () => {
  const conformance = await import("../src/conformance.ts");
  assert.equal(typeof conformance.runLocalizationContract, "function");
  assert.equal(typeof conformance.localizationContractMarkdown, "function");
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { exports: Record<string, unknown> };
  const levels = JSON.parse(readFileSync(new URL("../api/levels.json", import.meta.url), "utf8")) as { stable: string[] };
  const docs = readFileSync(new URL("../site/localization-contract.md", import.meta.url), "utf8");
  assert.ok(pkg.exports["./conformance"]);
  assert.ok(levels.stable.includes("export:./conformance"));
  assert.match(docs, /permalink: \/localization-contract\//);
  assert.match(docs, /@velella\/lateen\/conformance/);
  assert.match(docs, /runLocalizationContract/);
  assert.match(docs, /localizationContractMarkdown/);
  assert.match(docs, /adds no JavaScript, stylesheet, font or other asset/);
});

test("the specification, rules, report schema and fixtures freeze exactly the same IDs", () => {
  const spec = readFileSync(new URL("../spec/localization-contract/v1.md", import.meta.url), "utf8");
  const defined = [...spec.matchAll(/\*\*(LC-\d{3})/g)].map((match) => match[1]);
  const ids = LOCALIZATION_CONTRACT_RULES.map((rule) => rule.id);
  assert.deepEqual([...new Set(defined)].sort(), [...ids].sort());
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(Object.keys(manifest.fail).sort(), [...ids].sort());
  assert.equal(manifest.version, 1);
  assert.equal((schema as { properties: { profile: { const: string } } }).properties.profile.const, "localization-contract/v1");
  assert.match(spec, /not a standard/i);
  assert.match(spec, /ReadinessStatus/);
  assert.match(spec, /schema\/i18n\.schema\.json/);
  assert.match(spec, /no parallel catalog schema/);
});

test("the passing corpus covers plurals, numerals, regional tags and author fallback deterministically", async () => {
  const first = await runLocalizationContract(passing);
  const second = await runLocalizationContract(passing);
  assert.equal(first.status, "pass", JSON.stringify(first.checks.filter((check) => check.status !== "pass")));
  assert.deepEqual(first, second);
  assert.equal(validate(first), true, JSON.stringify(validate.errors));
  assert.deepEqual(first.summary, {
    pass: first.checks.length,
    fail: 0,
    unknown: 0,
  });
  assert.ok(first.checks.some((check) => check.subject === "fa-many" && check.rule === "LC-020"));
  assert.ok(first.checks.some((check) => check.subject === "ar-many" && check.rule === "LC-020"));
  assert.equal(statuses(first, "LC-041").length, 2);
  assert.match(localizationContractMarkdown(first), /localization-contract\/v1/);
});

for (const rule of LOCALIZATION_CONTRACT_RULES) {
  test(`${rule.id} fails or rejects its own conformance fixture`, async () => {
    const input = JSON.parse(fixture(manifest.fail[rule.id] as string)) as Input;
    if (rule.id === "LC-001") {
      await assert.rejects(() => runLocalizationContract(input), /valid|supported|locale/i);
      return;
    }
    const report = await runLocalizationContract(input);
    assert.equal(report.status, "fail");
    assert.ok(statuses(report, rule.id).includes("fail"), JSON.stringify(report.checks));
    assert.equal(validate(report), true, JSON.stringify(validate.errors));
  });
}

test("invalid public input rejects before message measurement", async () => {
  await assert.rejects(() => runLocalizationContract({ ...clone(), cases: [] }), /at least one case/);
  const duplicateCatalog = clone();
  duplicateCatalog.catalogs[1] = { ...duplicateCatalog.catalogs[0]! };
  await assert.rejects(() => runLocalizationContract(duplicateCatalog), /exactly one|duplicate|en, fa and ar/);
  const unsupported = clone();
  unsupported.cases[0]!.locale = "nl";
  await assert.rejects(() => runLocalizationContract(unsupported), /supported locale/);
  const duplicateCase = clone();
  duplicateCase.cases[1]!.name = duplicateCase.cases[0]!.name;
  await assert.rejects(() => runLocalizationContract(duplicateCase), /unique case names/);
  const negative = clone();
  negative.cases[0]!.count = -1;
  await assert.rejects(() => runLocalizationContract(negative), /non-negative integer/);
  const invalidAuthorLocale = clone();
  invalidAuthorLocale.authorStrings![0]!.contentLocale = "not a tag";
  await assert.rejects(() => runLocalizationContract(invalidAuthorLocale), /valid|locale/i);
});

test("a missing message key fails explicitly instead of using English or the key", async () => {
  const input = JSON.parse(fixture(manifest.fail["LC-010"] as string)) as Input;
  const report = await runLocalizationContract(input);
  const failures = report.checks.filter((check) => check.status === "fail");
  assert.ok(failures.some((check) => check.rule === "LC-010" && check.message.includes("items_other")));
  assert.ok(failures.some((check) => check.rule === "LC-040" && check.subject === "missing-persian-key"));
  assert.doesNotMatch(JSON.stringify(report), /2 items/);
});

test("the installed official i18n schema rejects an empty message", async () => {
  const input = clone();
  input.catalogs[0]!.messages.safe = "";
  const report = await runLocalizationContract(input);
  assert.ok(report.checks.some((check) => check.rule === "LC-010" && check.subject === "en" && check.status === "fail"));
});

test("Markdown escapes hostile evidence and rejects a stale report contract", async () => {
  const report = await runLocalizationContract(passing);
  report.checks[0]!.subject = "<script>alert(1)</script> | [click](javascript:alert(1))\nnext";
  report.checks[0]!.message = "x \\ | <b>not html</b>\nnext";
  const markdown = localizationContractMarkdown(report);
  assert.doesNotMatch(markdown, /<script>/i);
  assert.doesNotMatch(markdown, /<b>/i);
  assert.doesNotMatch(markdown, /\[click\]\(/);
  assert.doesNotMatch(markdown, /\nnext/);
  assert.ok(markdown.includes("x \\\\ \\|"));
  assert.throws(() => localizationContractMarkdown({ ...report, reportVersion: 2 } as unknown as Report), /unsupported localization contract report/);
});
