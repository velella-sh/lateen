import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";
import { Ajv2020 } from "ajv/dist/2020.js";
import { chromium, type Browser } from "playwright";
import {
  READER_PROFILE_RULES,
  readerProfileMarkdown,
  runReaderProfile,
  type ReaderProfileReport,
} from "../src/conformance.ts";

const fixture = (name: string): string => readFileSync(new URL(`../fixtures/reader-profile/${name}`, import.meta.url), "utf8");
const manifest = JSON.parse(fixture("manifest.json")) as { version: 1; pass: string; fail: Record<string, string> };
const schema = JSON.parse(readFileSync(new URL("../schema/reader-profile-report.schema.json", import.meta.url), "utf8")) as object;
const validate = new Ajv2020({ strict: false }).compile(schema);

let browser: Browser | undefined;
try {
  browser = await chromium.launch();
} catch {
  browser = undefined;
}
const skip = browser === undefined ? "Chromium is not installed (npx playwright install chromium)" : false;
after(async () => browser?.close());

const check = (name: string, html: string): Promise<ReaderProfileReport> => runReaderProfile({ pages: [{ name, html }] }, { browser });
const statusOf = (report: ReaderProfileReport, rule: string): string | undefined =>
  report.pages[0]?.checks.find((candidate) => candidate.rule === rule)?.status;

test("the public export is stable and the docs describe the installed-package entry point", () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { exports: Record<string, string | { types: string; default: string }> };
  const levels = JSON.parse(readFileSync(new URL("../api/levels.json", import.meta.url), "utf8")) as { stable: string[] };
  const docs = readFileSync(new URL("../site/reader-profile.md", import.meta.url), "utf8");
  assert.deepEqual(pkg.exports["./conformance"], { types: "./dist/src/conformance.d.ts", default: "./dist/conformance.js" });
  assert.ok(levels.stable.includes("export:./conformance"));
  assert.match(docs, /@velella\/lateen\/conformance/);
  assert.match(docs, /runReaderProfile/);
  assert.match(docs, /permalink: \/reader-profile\//);
});

test("the specification, rules and fixtures name exactly the same stable IDs and measurement methods", () => {
  const spec = readFileSync(new URL("../spec/reader-profile/v1.md", import.meta.url), "utf8");
  const defined = [...spec.matchAll(/\*\*(RP-\d{3})/g)].map((match) => match[1]);
  const ids = READER_PROFILE_RULES.map((rule) => rule.id);
  assert.deepEqual([...new Set(defined)].sort(), [...ids].sort());
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(Object.keys(manifest.fail).sort(), [...ids].sort());
  assert.equal(manifest.version, 1);
  assert.ok(READER_PROFILE_RULES.every((rule) => rule.title.length > 0 && rule.method.length > 0));
  assert.match(spec, /320 CSS pixels/);
  assert.match(spec, /JavaScript disabled/);
  assert.match(spec, /not a standard/i);
});

test("invalid public input is rejected before a browser starts", async () => {
  await assert.rejects(() => runReaderProfile({ pages: [] }, { browser: null }), /at least one page/);
  await assert.rejects(
    () => runReaderProfile({ pages: [{ name: "same", html: "one" }, { name: "same", html: "two" }] }, { browser: null }),
    /unique page names/,
  );
  await assert.rejects(() => runReaderProfile({ pages: [{ name: "bad", url: "javascript:alert(1)" }] }, { browser: null }), /http\(s\) URL/);
  await assert.rejects(
    () => runReaderProfile({ pages: [{ name: "credentials", url: "https://user:secret@example.com/" }] }, { browser: null }),
    /must not contain credentials/,
  );
  await assert.rejects(() => runReaderProfile({ pages: [{ name: "", html: "main" }] }, { browser: null }), /non-empty page name/);
});

test("an unavailable browser is unknown, never a pass", async () => {
  const report = await runReaderProfile({ pages: [{ name: "plain", html: fixture("pass.html") }] }, { browser: null });
  assert.equal(report.status, "unknown");
  assert.equal(report.summary.unknown, READER_PROFILE_RULES.length);
  assert.equal(report.summary.pass, 0);
  assert.ok(report.pages[0]?.checks.every((check) => check.status === "unknown" && /browser/i.test(check.message)));
  assert.equal(validate(report), true, JSON.stringify(validate.errors));
});

test("the passing non-Lateen fixture satisfies every rule and produces a schema-valid deterministic report", { skip }, async () => {
  const first = await check("external", fixture("pass.html"));
  const second = await check("external", fixture("pass.html"));
  assert.equal(first.status, "pass");
  assert.deepEqual(first.summary, { pass: READER_PROFILE_RULES.length, fail: 0, unknown: 0 });
  assert.deepEqual(first, second);
  assert.equal(validate(first), true, JSON.stringify(validate.errors));
  assert.match(readerProfileMarkdown(first), /reader-profile\/v1/);
});

for (const rule of READER_PROFILE_RULES) {
  test(`${rule.id} fails its own conformance fixture`, { skip }, async () => {
    const file = manifest.fail[rule.id];
    assert.ok(file, `${rule.id} has a fail fixture`);
    const report = await check(rule.id, fixture(file));
    assert.equal(statusOf(report, rule.id), "fail");
    assert.equal(report.status, "fail");
    assert.equal(validate(report), true, JSON.stringify(validate.errors));
  });
}

test("negative tabindex controls are not counted as keyboard tab stops", { skip }, async () => {
  const report = await check("negative-tabindex", fixture("pass.html").replace('class="skip-link"', 'class="skip-link" tabindex="-1"'));
  assert.equal(statusOf(report, "RP-020"), "pass");
  assert.equal(statusOf(report, "RP-070"), "pass");
  assert.equal(statusOf(report, "RP-021"), "fail");
});

test("an RTL non-Lateen page follows the same reading contract", { skip }, async () => {
  const rtl = fixture("pass.html")
    .replace('lang="en" dir="ltr"', 'lang="fa" dir="rtl"')
    .replace("A readable document", "یک سند خوانا")
    .replace("Reading works without JavaScript.", "خواندن بدون جاوااسکریپت هم ممکن است.");
  const report = await check("rtl", rtl);
  assert.equal(report.status, "pass");
  assert.equal(statusOf(report, "RP-062"), "pass");
});

test("a page that cannot be loaded reports unknown checks without recording credentials or leaking a context", { skip }, async () => {
  const contexts = browser?.contexts().length;
  const report = await runReaderProfile({ pages: [{ name: "missing", url: "http://127.0.0.1:1/not-found" }] }, { browser });
  assert.equal(report.status, "unknown");
  assert.equal(report.summary.unknown, READER_PROFILE_RULES.length);
  assert.doesNotMatch(JSON.stringify(report), /127\.0\.0\.1:1/);
  assert.equal(browser?.contexts().length, contexts);
});

test("Markdown escapes hostile page names and rejects a stale report contract", async () => {
  const report = await runReaderProfile({ pages: [{ name: "x \\ | <SCRIPT>alert(1)</SCRIPT>\nnext", html: "plain" }] }, { browser: null });
  const markdown = readerProfileMarkdown(report);
  assert.doesNotMatch(markdown, /<script>/i);
  assert.ok(markdown.includes("x \\\\ \\|"));
  assert.doesNotMatch(markdown, /x \|/);
  assert.doesNotMatch(markdown, /\nnext/);
  assert.throws(() => readerProfileMarkdown({ ...report, reportVersion: 2 } as unknown as ReaderProfileReport), /unsupported reader profile report/);
});
