import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Ajv2020 } from "ajv/dist/2020.js";

type Status = "pass" | "fail" | "unknown";
type Check = { rule: string; subject: string; status: Status; message: string };
type Report = {
  reportVersion: 1;
  profile: "rtl-dates/v1";
  tool: "@velella/lateen/conformance";
  status: Status;
  summary: { pass: number; fail: number; unknown: number };
  rules: { id: string; title: string; method: string }[];
  checks: Check[];
};
type Input = {
  cases: {
    name: string;
    locale: string;
    date: string;
    calendar?: string;
    numberingSystem?: string;
    rendered: { datetime: string; text: string } | null;
    manualReason?: string;
  }[];
  orders?: {
    name: string;
    direction: string;
    order: string;
    items: string[];
    actual: string[];
  }[];
};
type RtlDatesModule = {
  RTL_DATES_RULES: readonly Report["rules"][number][];
  runRtlDates: (input: Input) => Promise<Report>;
  rtlDatesMarkdown: (report: Report) => string;
};

const conformance = await import("../src/conformance.ts") as unknown as RtlDatesModule;
const { rtlDatesMarkdown, runRtlDates } = conformance;
const rules = conformance.RTL_DATES_RULES ?? [];
const fixture = (name: string): string => readFileSync(new URL(`../fixtures/rtl-dates/${name}`, import.meta.url), "utf8");
const manifest = JSON.parse(fixture("manifest.json")) as { version: 1; pass: string; fail: Record<string, string> };
const passing = JSON.parse(fixture(manifest.pass)) as Input;
const schema = JSON.parse(readFileSync(new URL("../schema/rtl-dates-report.schema.json", import.meta.url), "utf8")) as object;
const validate = new Ajv2020({ strict: false }).compile(schema);
const clone = (): Input => structuredClone(passing);
const statuses = (report: Report, rule: string): Status[] => report.checks.filter((check) => check.rule === rule).map((check) => check.status);

test("the public conformance export, docs and stable API expose the RTL dates checker", async () => {
  const module = await import("../src/conformance.ts");
  assert.equal(typeof module.runRtlDates, "function");
  assert.equal(typeof module.rtlDatesMarkdown, "function");
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { exports: Record<string, unknown> };
  const levels = JSON.parse(readFileSync(new URL("../api/levels.json", import.meta.url), "utf8")) as { stable: string[] };
  const docs = readFileSync(new URL("../site/rtl-dates.md", import.meta.url), "utf8");
  assert.ok(pkg.exports["./conformance"]);
  assert.ok(levels.stable.includes("export:./conformance"));
  assert.match(docs, /permalink: \/rtl-dates\//);
  assert.match(docs, /@velella\/lateen\/conformance/);
  assert.match(docs, /runRtlDates/);
  assert.match(docs, /rtlDatesMarkdown/);
  assert.match(docs, /adds no JavaScript, stylesheet, font or other asset/);
});

test("the specification, rules, report schema and fixtures freeze exactly the same IDs", () => {
  const spec = readFileSync(new URL("../spec/rtl-dates/v1.md", import.meta.url), "utf8");
  const source = readFileSync(new URL("../src/rtl-dates.ts", import.meta.url), "utf8");
  const defined = [...spec.matchAll(/\*\*(RD-\d{3})/g)].map((match) => match[1]);
  const ids = rules.map((rule) => rule.id);
  assert.deepEqual([...new Set(defined)].sort(), [...ids].sort());
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(Object.keys(manifest.fail).sort(), [...ids].sort());
  assert.equal(manifest.version, 1);
  assert.equal((schema as { properties: { profile: { const: string } } }).properties.profile.const, "rtl-dates/v1");
  assert.match(spec, /not a standard/i);
  assert.match(spec, /ReadinessStatus/);
  assert.match(source, /Intl\.DateTimeFormat/);
  assert.doesNotMatch(source, /from "\.\/dates\.ts"/);
});

test("the passing corpus covers calendars, precision, UTC instants and both reading directions", async () => {
  const first = await runRtlDates(passing);
  const second = await runRtlDates(passing);
  assert.equal(first.status, "pass", JSON.stringify(first.checks.filter((check) => check.status !== "pass")));
  assert.deepEqual(first, second);
  assert.equal(validate(first), true, JSON.stringify(validate.errors));
  assert.deepEqual(first.summary, { pass: first.checks.length, fail: 0, unknown: 0 });
  assert.equal(statuses(first, "RD-030").length, 2);
  assert.ok(first.checks.some((check) => check.subject === "utc-instant" && check.rule === "RD-040"));
  assert.ok(first.checks.some((check) => check.subject === "regional-arabic" && check.rule === "RD-010"));
  assert.match(rtlDatesMarkdown(first), /rtl-dates\/v1/);
});

for (const rule of rules) {
  test(`${rule.id} fails or rejects its own conformance fixture`, async () => {
    const input = JSON.parse(fixture(manifest.fail[rule.id] as string)) as Input;
    if (rule.id === "RD-001") {
      assert.throws(() => runRtlDates(input), /valid|supported|locale/i);
      return;
    }
    const report = await runRtlDates(input);
    assert.equal(report.status, "fail");
    assert.ok(statuses(report, rule.id).includes("fail"), JSON.stringify(report.checks));
    assert.equal(validate(report), true, JSON.stringify(validate.errors));
  });
}

test("invalid public input rejects before date measurement", async () => {
  assert.throws(() => runRtlDates({ ...clone(), cases: [] }), /at least one case/);
  const duplicate = clone();
  duplicate.cases[1]!.name = duplicate.cases[0]!.name;
  assert.throws(() => runRtlDates(duplicate), /unique case names/);
  for (const date of ["2026-02-30", "2026-13", "2026-11T12:00:00Z", "not a date"]) {
    const input = clone();
    input.cases[0]!.date = date;
    assert.throws(() => runRtlDates(input), /engine|date|ISO/i, date);
  }
  const unsupported = clone();
  unsupported.cases[0]!.calendar = "chinese";
  assert.throws(() => runRtlDates(unsupported), /calendar/);
  const missingOrderItem = clone();
  missingOrderItem.orders![0]!.items = ["missing-case", "persian-day"];
  assert.throws(() => runRtlDates(missingOrderItem), /existing case|unknown case/i);
});

test("an explicit manual item is unknown and an unexplained omission fails", async () => {
  const manual = clone();
  manual.cases = [{
    name: "manual-date",
    locale: "fa-IR",
    date: "2026-03-21",
    rendered: null,
    manualReason: "The importer could not map this date.",
  }];
  manual.orders = [];
  const report = await runRtlDates(manual);
  assert.equal(report.status, "unknown");
  assert.deepEqual(statuses(report, "RD-050"), ["pass"]);
  assert.ok(statuses(report, "RD-010").includes("unknown"));
  assert.equal(validate(report), true, JSON.stringify(validate.errors));

  const omitted = clone();
  omitted.cases = [{ name: "dropped-date", locale: "fa-IR", date: "2026-03-21", rendered: null }];
  omitted.orders = [];
  const failed = await runRtlDates(omitted);
  assert.equal(failed.status, "fail");
  assert.deepEqual(statuses(failed, "RD-050"), ["fail"]);
});

test("an order cannot drop or duplicate an item", async () => {
  const input = clone();
  input.orders![0]!.actual = ["persian-month", "persian-month", "persian-year"];
  const report = await runRtlDates(input);
  assert.ok(report.checks.some((check) => check.rule === "RD-030" && check.subject === "rtl-descending" && check.status === "fail"));
});

test("reports are byte-identical under host time zones on both sides of the date line", () => {
  const moduleUrl = new URL("../src/conformance.ts", import.meta.url).href;
  const inputUrl = new URL(`../fixtures/rtl-dates/${manifest.pass}`, import.meta.url).href;
  const script = `
    import { readFileSync } from "node:fs";
    import { runRtlDates } from ${JSON.stringify(moduleUrl)};
    const input = JSON.parse(readFileSync(new URL(${JSON.stringify(inputUrl)}), "utf8"));
    console.log(JSON.stringify(await runRtlDates(input)));
  `;
  const outputs = ["UTC", "Pacific/Kiritimati", "Pacific/Niue"].map((zone) => {
    const run = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
      encoding: "utf8",
      env: { ...process.env, NODE_TEST_CONTEXT: undefined, NODE_V8_COVERAGE: "", TZ: zone },
    });
    assert.equal(run.status, 0, run.stderr);
    return run.stdout;
  });
  assert.equal(outputs[1], outputs[0]);
  assert.equal(outputs[2], outputs[0]);
});

test("Markdown escapes hostile evidence and rejects a stale report contract", async () => {
  const report = await runRtlDates(passing);
  report.checks[0]!.subject = "<script>alert(1)</script> | [click](javascript:alert(1))\nnext";
  report.checks[0]!.message = "x \\ | <b>not html</b>\nnext";
  const markdown = rtlDatesMarkdown(report);
  assert.doesNotMatch(markdown, /<script>/i);
  assert.doesNotMatch(markdown, /<b>/i);
  assert.doesNotMatch(markdown, /\[click\]\(/);
  assert.doesNotMatch(markdown, /\nnext/);
  assert.ok(markdown.includes("x \\\\ \\|"));
  assert.throws(() => rtlDatesMarkdown({ ...report, reportVersion: 2 } as unknown as Report), /unsupported rtl dates report/);
});
