import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { Ajv2020 } from "ajv/dist/2020.js";
import { chromium, type Browser } from "playwright";
import type { BidiProfileInput, ReaderProfileInput } from "../src/conformance.ts";
import type { VisualCheckOptions } from "../visual/index.ts";

type Status = "pass" | "fail" | "unknown" | "not-run";
type Report = {
  reportVersion: 1;
  profile: "conformance-export/v1";
  tool: "@velella/lateen/conformance";
  status: Status;
  summary: Record<Status, number>;
  rules: { id: string; title: string; method: string }[];
  suites: { profile: string; status: Status; report?: { status: string; pages?: { name: string }[] } }[];
};
type Input = { reader: ReaderProfileInput; bidi: BidiProfileInput; visual: VisualCheckOptions };
type ConformanceModule = {
  CONFORMANCE_EXPORT_RULES: readonly Report["rules"][number][];
  runConformance(input: Input, options?: { browser?: Browser | null | undefined }): Promise<{ report: Report; markdown: string }>;
  conformanceMarkdown(report: Report): string;
};

const conformance = await import("../src/conformance.ts") as unknown as ConformanceModule;
const { CONFORMANCE_EXPORT_RULES, conformanceMarkdown, runConformance } = conformance;
const fixture = (name: string): string => readFileSync(new URL(`../fixtures/conformance-export/${name}`, import.meta.url), "utf8");
const manifest = JSON.parse(fixture("manifest.json")) as { version: 1; pass: string; fail: string; notRun: string };
const schema = JSON.parse(readFileSync(new URL("../schema/conformance-export-report.schema.json", import.meta.url), "utf8")) as object;
const ajv = new Ajv2020({ strict: false });
for (const name of ["reader-profile-report", "bidi-profile-report", "visual-regression-contract-report"]) {
  ajv.addSchema(JSON.parse(readFileSync(new URL(`../schema/${name}.schema.json`, import.meta.url), "utf8")) as object);
}
const validate = ajv.compile(schema);
const page = fixture("page.html");

let browser: Browser | undefined;
try {
  browser = await chromium.launch();
} catch {
  browser = undefined;
}
const skip = browser === undefined ? "Chromium is not installed (npx playwright install chromium)" : false;
after(async () => browser?.close());

function input(root: string, html = page): Input {
  return {
    reader: { pages: [{ name: "independent", html }] },
    bidi: { pages: [{ name: "independent", html }] },
    visual: {
      site: join(root, "site"),
      pages: [{ name: "home", path: "/", direction: "rtl", scheme: "light", javaScript: false }],
      baselines: join(root, "baselines"),
      out: join(root, "out"),
      update: true,
    },
  };
}

test("the specification, stable rule IDs, docs and public export describe one runner", () => {
  const spec = readFileSync(new URL("../spec/conformance-export/v1.md", import.meta.url), "utf8");
  const defined = [...spec.matchAll(/\*\*(CE-\d{3})/g)].map((match) => match[1]);
  const ids = CONFORMANCE_EXPORT_RULES.map((rule) => rule.id);
  assert.deepEqual([...new Set(defined)].sort(), [...ids].sort());
  assert.equal(new Set(ids).size, ids.length);
  assert.match(spec, /not a standard/i);
  assert.match(spec, /reader-profile\/v1/);
  assert.match(spec, /bidi-profile\/v1/);
  assert.match(spec, /visual-regression-contract\/v1/);
  assert.match(spec, /not-run/);
  const docs = readFileSync(new URL("../site/conformance.md", import.meta.url), "utf8");
  assert.match(docs, /permalink: \/conformance\//);
  assert.match(docs, /runConformance/);
  assert.match(docs, /@velella\/lateen\/conformance/);
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { exports: Record<string, unknown> };
  assert.ok(pkg.exports["./conformance"]);
});

test("pass, fail and not-run fixtures validate against the aggregate and existing public schemas", () => {
  assert.equal(manifest.version, 1);
  for (const [file, status] of [[manifest.pass, "pass"], [manifest.fail, "fail"], [manifest.notRun, "not-run"]] as const) {
    const report = JSON.parse(fixture(file)) as Report;
    assert.equal(report.status, status);
    assert.equal(validate(report), true, JSON.stringify(validate.errors));
    assert.equal(Object.values(report.summary).reduce((sum, count) => sum + count, 0), report.suites.length);
    assert.match(conformanceMarkdown(report), /conformance-export\/v1/);
  }
  const missingReport = JSON.parse(fixture(manifest.pass)) as Report;
  delete missingReport.suites[0]?.report;
  assert.equal(validate(missingReport), false);
  const unrunWithReport = JSON.parse(fixture(manifest.notRun)) as Report;
  unrunWithReport.suites[0] = { ...JSON.parse(fixture(manifest.pass)).suites[0], status: "not-run" };
  assert.equal(validate(unrunWithReport), false);
});

test("an explicitly unavailable browser records every suite as not-run, never pass", async () => {
  const result = await runConformance(input("/not/read"), { browser: null });
  assert.equal(result.report.status, "not-run");
  assert.deepEqual(result.report.summary, { pass: 0, fail: 0, unknown: 0, "not-run": 3 });
  assert.ok(result.report.suites.every((suite) => suite.status === "not-run" && suite.report === undefined));
  assert.equal(validate(result.report), true, JSON.stringify(validate.errors));
  assert.equal(result.markdown, conformanceMarkdown(result.report));
  await assert.rejects(() => runConformance({ ...input("/not/read"), reader: { pages: [] } }, { browser: null }), /at least one page/);
});

test("a clean independent page runs reader, bidi and visual suites through the single entry point", { skip }, async () => {
  const root = mkdtempSync(join(tmpdir(), "lateen-conformance-export-"));
  try {
    writeFileSync(join(root, "page.html"), page);
    const options = input(root);
    const { mkdirSync } = await import("node:fs");
    mkdirSync(options.visual.site, { recursive: true });
    writeFileSync(join(options.visual.site, "index.html"), page);
    const first = await runConformance(options, { browser });
    assert.equal(first.report.status, "pass", JSON.stringify(first.report.suites));
    assert.deepEqual(first.report.summary, { pass: 3, fail: 0, unknown: 0, "not-run": 0 });
    assert.deepEqual(first.report.suites.map((suite) => suite.status), ["pass", "pass", "pass"]);
    assert.equal(validate(first.report), true, JSON.stringify(validate.errors));
    assert.equal(browser?.isConnected(), true, "the runner does not close a caller-owned browser");
    assert.match(first.markdown, /reader-profile\/v1/);
    assert.match(first.markdown, /bidi-profile\/v1/);
    assert.match(first.markdown, /visual-regression-contract\/v1/);

    const failed = await runConformance(input(root, page.replace("<h1>", "<h2>").replace("</h1>", "</h2>")), { browser });
    assert.equal(failed.report.status, "fail");
    assert.equal(failed.report.suites[0]?.status, "fail");
    assert.equal(failed.report.suites[1]?.status, "pass");
    assert.equal(failed.report.suites[2]?.status, "pass");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("aggregate Markdown escapes nested evidence and rejects an unsupported contract", () => {
  const report = JSON.parse(fixture(manifest.pass)) as Report;
  const pageReport = report.suites[0]?.report;
  assert.ok(pageReport?.pages?.[0]);
  pageReport.pages[0].name = "<script>alert(1)</script> | [click](javascript:alert(1))\nnext";
  const markdown = conformanceMarkdown(report);
  assert.doesNotMatch(markdown, /<script>/i);
  assert.doesNotMatch(markdown, /\[click\]\(/);
  assert.doesNotMatch(markdown, /\nnext/);
  assert.throws(() => conformanceMarkdown({ ...report, reportVersion: 2 } as unknown as Report), /unsupported conformance export report/);
});
