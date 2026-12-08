import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Ajv2020 } from "ajv/dist/2020.js";
import type { ReportSet } from "@velella/mizzen/contracts";
import { validate } from "../src/report-schema.ts";

type Mutable<T> = T extends readonly (infer Item)[] ? Mutable<Item>[] : T extends object ? { -readonly [Key in keyof T]: Mutable<T[Key]> } : T;
type MutableReportSet = Mutable<ReportSet>;
type Status = "pass" | "fail" | "unknown" | "not-run" | "stale" | "not-applicable";
type Check = { id: string; status: Status; message: string };
type Report = {
  reportVersion: 1;
  profile: "public-report-profile/v1";
  tool: "@velella/lateen/conformance";
  title: string;
  status: Status;
  summary: Record<Status, number>;
  rules: { id: string; title: string; method: string }[];
  runs: { id: string; status: Status; checks: Check[] }[];
};
type Input = {
  report: unknown;
  scope: string;
  revision?: string;
  checks: readonly string[];
  notApplicable?: readonly string[];
  asOf?: string | undefined;
  maxAgeDays?: number | undefined;
};
type PublicReportModule = {
  PUBLIC_REPORT_PROFILE_RULES: readonly Report["rules"][number][];
  runPublicReportProfile(input: Input): Promise<Report>;
  publicReportProfileMarkdown(report: Report): string;
};

const { PUBLIC_REPORT_PROFILE_RULES, publicReportProfileMarkdown, runPublicReportProfile } = await import("../src/conformance.ts") as unknown as PublicReportModule;
const fixture = (name: string): string => readFileSync(new URL(`../fixtures/public-report-profile/${name}`, import.meta.url), "utf8");
const manifest = JSON.parse(fixture("manifest.json")) as { version: 1; pass: string; fail: string };
const passInput = JSON.parse(fixture(manifest.pass)) as ReportSet;
const failInput = JSON.parse(fixture(manifest.fail)) as ReportSet;
const outputSchema = JSON.parse(readFileSync(new URL("../schema/public-report-profile-report.schema.json", import.meta.url), "utf8")) as object;
const officialSchema = JSON.parse(readFileSync(new URL("../node_modules/@velella/mizzen/schema/report-set.schema.json", import.meta.url), "utf8"));
const ajv = new Ajv2020({ strict: false });
const validateOutput = ajv.compile(outputSchema);
const validateOfficial = ajv.compile(officialSchema);
const options = (report: unknown, override: Partial<Input> = {}): Input => ({
  report,
  scope: "docs-en",
  revision: "0123abcd",
  checks: ["links", "headings", "print"],
  notApplicable: ["print"],
  asOf: "2026-12-08",
  maxAgeDays: 14,
  ...override,
});
const check = (report: Report, id: string, run = 0): Check | undefined => report.runs[run]?.checks.find((candidate) => candidate.id === id);
const clone = (value: ReportSet = passInput): MutableReportSet => structuredClone(value) as MutableReportSet;

test("the public export, specification, rules and docs freeze the same contract", () => {
  assert.ok(Array.isArray(PUBLIC_REPORT_PROFILE_RULES), "the public rule list exists");
  const spec = readFileSync(new URL("../spec/public-report-profile/v1.md", import.meta.url), "utf8");
  const defined = [...spec.matchAll(/\*\*(PRP-\d{3})/g)].map((match) => match[1]);
  const ids = PUBLIC_REPORT_PROFILE_RULES.map((rule) => rule.id);
  assert.deepEqual([...new Set(defined)].sort(), [...ids].sort());
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(manifest.version, 1);
  assert.match(spec, /not a standard/i);
  assert.match(spec, /ReportSet/);
  assert.match(spec, /ReadinessStatus/);
  assert.match(spec, /Node-only tooling/);
  const docs = readFileSync(new URL("../site/public-report-profile.md", import.meta.url), "utf8");
  assert.match(docs, /permalink: \/public-report-profile\//);
  assert.match(docs, /runPublicReportProfile/);
  assert.match(docs, /publicReportProfileMarkdown/);
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { exports: Record<string, unknown> };
  assert.ok(pkg.exports["./conformance"]);
});

test("independent pass and fail fixtures satisfy the official input and public output schemas", async () => {
  for (const [input, status, summary] of [
    [passInput, "pass", { pass: 2, fail: 0, unknown: 0, "not-run": 0, stale: 0, "not-applicable": 1 }],
    [failInput, "fail", { pass: 1, fail: 1, unknown: 0, "not-run": 0, stale: 0, "not-applicable": 1 }],
  ] as const) {
    assert.equal(validateOfficial(input), true, JSON.stringify(validateOfficial.errors));
    assert.deepEqual(validate(officialSchema, input), []);
    const first = await runPublicReportProfile(options(input));
    const second = await runPublicReportProfile(options(input));
    assert.deepEqual(first, second);
    assert.equal(first.status, status, JSON.stringify(first.runs));
    assert.deepEqual(first.summary, summary);
    assert.equal(validateOutput(first), true, JSON.stringify(validateOutput.errors));
    assert.match(publicReportProfileMarkdown(first), /public-report-profile\/v1/);
    assert.equal(check(first, "print")?.status, "not-applicable");
  }
});

test("malformed, unsupported, ambiguous and unsafe reports are rejected", async () => {
  await assert.rejects(() => runPublicReportProfile(options(null)), /official ReportSet/);
  await assert.rejects(() => runPublicReportProfile(options({ ...clone(), schemaVersion: 2 })), /official ReportSet/);
  const duplicateRuns = clone();
  duplicateRuns.runs.push(duplicateRuns.runs[0]!);
  await assert.rejects(() => runPublicReportProfile(options(duplicateRuns)), /unique run IDs/);
  const duplicateChecks = clone();
  duplicateChecks.runs[0]!.checks.push(duplicateChecks.runs[0]!.checks[0]!);
  await assert.rejects(() => runPublicReportProfile(options(duplicateChecks)), /unique check IDs/);
  const badComparison = clone();
  badComparison.comparisons.push({ base: "current", head: "absent" });
  await assert.rejects(() => runPublicReportProfile(options(badComparison)), /unknown run/);
  const credentials = clone();
  credentials.runs[0]!.evidence = ["https://user:secret@example.test/report"];
  await assert.rejects(() => runPublicReportProfile(options(credentials)), /without credentials/);
  const unsafe = clone();
  unsafe.runs[0]!.evidence = ["javascript:alert(1)"];
  await assert.rejects(() => runPublicReportProfile(options(unsafe)), /official ReportSet/);
});

test("public expectations reject ambiguous or nondeterministic options", async () => {
  await assert.rejects(() => runPublicReportProfile(options(clone(), { scope: " " })), /non-empty scope/);
  await assert.rejects(() => runPublicReportProfile(options(clone(), { checks: [] })), /at least one expected check/);
  await assert.rejects(() => runPublicReportProfile(options(clone(), { checks: ["links", "links"] })), /unique expected check/);
  await assert.rejects(() => runPublicReportProfile(options(clone(), { notApplicable: ["other"] })), /subset/);
  await assert.rejects(() => runPublicReportProfile(options(clone(), { asOf: undefined })), /together/);
  await assert.rejects(() => runPublicReportProfile(options(clone(), { asOf: "2026-02-30" })), /valid ISO date/);
  await assert.rejects(() => runPublicReportProfile(options(clone(), { maxAgeDays: -1 })), /non-negative integer/);
});

test("missing and skipped expected checks are not-run and extra failures remain visible", async () => {
  const missing = clone();
  missing.runs[0]!.checks = missing.runs[0]!.checks.filter((entry) => entry.id !== "links");
  const missingReport = await runPublicReportProfile(options(missing));
  assert.equal(check(missingReport, "links")?.status, "not-run");
  assert.equal(missingReport.status, "not-run");
  assert.equal(missingReport.summary.pass, 1);

  const skipped = clone();
  skipped.runs[0]!.checks[0]!.status = "skipped";
  const skippedReport = await runPublicReportProfile(options(skipped));
  assert.equal(check(skippedReport, "links")?.status, "not-run");
  assert.equal(skippedReport.summary.pass, 1);

  const extra = clone();
  extra.runs[0]!.checks.push({ id: "unexpected", status: "failed" });
  const extraReport = await runPublicReportProfile(options(extra));
  assert.equal(check(extraReport, "unexpected")?.status, "fail");
  assert.equal(extraReport.status, "fail");
});

test("unknown, missing evidence and incomplete coverage never become passes", async () => {
  const unknownInput = clone();
  unknownInput.runs[0]!.checks[0]!.status = "unknown";
  const unknownReport = await runPublicReportProfile(options(unknownInput));
  assert.equal(check(unknownReport, "links")?.status, "unknown");
  assert.equal(check(unknownReport, "headings")?.status, "pass");
  assert.equal(unknownReport.status, "unknown");

  for (const mutate of [
    (report: MutableReportSet) => { report.runs[0]!.evidence = []; },
    (report: MutableReportSet) => { delete report.runs[0]!.evidence; },
    (report: MutableReportSet) => { report.runs[0]!.coverage = "partial"; },
    (report: MutableReportSet) => { report.runs[0]!.coverage = "unavailable"; },
  ]) {
    const input = clone();
    mutate(input);
    const report = await runPublicReportProfile(options(input));
    assert.equal(check(report, "links")?.status, "unknown");
    assert.equal(check(report, "headings")?.status, "unknown");
    assert.equal(report.summary.pass, 0);
    assert.equal(report.status, "unknown");
  }
});

test("scope, revision and age mismatches are stale rather than passes", async () => {
  for (const override of [
    { scope: "docs-fa" },
    { revision: "different" },
    { asOf: "2027-01-01", maxAgeDays: 14 },
  ]) {
    const report = await runPublicReportProfile(options(clone(), override));
    assert.equal(check(report, "links")?.status, "stale");
    assert.equal(check(report, "headings")?.status, "stale");
    assert.equal(check(report, "print")?.status, "not-applicable");
    assert.equal(report.summary.pass, 0);
    assert.equal(report.status, "stale");
  }
});

test("a failed outcome from another revision is stale, not a current failure", async () => {
  const input = clone();
  input.runs[0]!.checks[0]!.status = "failed";
  const report = await runPublicReportProfile(options(input, { revision: "different" }));
  assert.equal(check(report, "links")?.status, "stale");
  assert.equal(report.summary.fail, 0);
  assert.equal(report.status, "stale");
});

test("a freshness read with a missing or future date is unknown", async () => {
  for (const date of [undefined, "2026-12-09"]) {
    const input = clone();
    if (date === undefined) delete input.runs[0]!.date;
    else input.runs[0]!.date = date;
    const report = await runPublicReportProfile(options(input));
    assert.equal(check(report, "links")?.status, "unknown");
    assert.equal(report.status, "unknown");
  }
});

test("a current failure wins over a not-applicable declaration", async () => {
  const input = clone();
  input.runs[0]!.checks[2]!.status = "failed";
  const report = await runPublicReportProfile(options(input));
  assert.equal(check(report, "print")?.status, "fail");
  assert.equal(report.status, "fail");
  assert.equal(report.summary["not-applicable"], 0);
});

test("aggregation uses fail, stale, unknown, not-run, pass and not-applicable precedence", async () => {
  const input = clone();
  input.runs[0]!.checks[0]!.status = "skipped";
  input.runs.push({ ...structuredClone(input.runs[0]!), id: "failed", checks: [{ id: "links", status: "failed" }] });
  const report = await runPublicReportProfile(options(input));
  assert.equal(report.runs[0]?.status, "not-run");
  assert.equal(report.runs[1]?.status, "fail");
  assert.equal(report.status, "fail");
  assert.equal(Object.values(report.summary).reduce((sum, count) => sum + count, 0), 6);

  const applicableOnly = await runPublicReportProfile(options(clone(), { checks: ["print"], notApplicable: ["print"] }));
  assert.equal(applicableOnly.runs[0]?.checks.length, 3);
  assert.equal(applicableOnly.status, "pass", "other reported passing checks remain applicable");
  const onlyNa = clone();
  onlyNa.runs[0]!.checks = [{ id: "print", status: "skipped" }];
  const naReport = await runPublicReportProfile(options(onlyNa, { checks: ["print"], notApplicable: ["print"] }));
  assert.equal(naReport.status, "not-applicable");
  assert.equal(naReport.summary["not-applicable"], 1);
});

test("Markdown escapes hostile text and rejects an unsupported output contract", async () => {
  const input = clone();
  const hostile = "<script>alert(1)</script> | [click](javascript:alert(1)) ![tracker](https://attacker.test/pixel) `code` https://evil.test\nnext\r![row](https://row.test)";
  input.title = hostile;
  input.runs[0]!.checks[0]!.id = hostile;
  input.runs[0]!.checks[0]!.detail = hostile;
  const report = await runPublicReportProfile(options(input, { checks: [hostile, "headings", "print"] }));
  const markdown = publicReportProfileMarkdown(report);
  assert.doesNotMatch(markdown, /<script>/i);
  assert.ok(markdown.includes("\\|"));
  assert.doesNotMatch(markdown, /\[click\]\(/);
  assert.doesNotMatch(markdown, /!\[tracker\]\(/);
  assert.doesNotMatch(markdown, /`code`/);
  assert.doesNotMatch(markdown, /javascript:alert/);
  assert.doesNotMatch(markdown, /https:\/\/(?:attacker|evil|row)/);
  assert.doesNotMatch(markdown, /\r/);
  assert.doesNotMatch(markdown, /ci\.example\.test/);
  assert.throws(() => publicReportProfileMarkdown({ ...report, reportVersion: 2 } as unknown as Report), /unsupported public report profile/);
  assert.throws(() => publicReportProfileMarkdown({ ...report, profile: "other/v1" } as unknown as Report), /unsupported public report profile/);
});
