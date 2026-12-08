import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";
import { Ajv2020 } from "ajv/dist/2020.js";
import { chromium, type Browser } from "playwright";

type Status = "pass" | "fail" | "unknown";
type Check = { rule: string; status: Status; message: string };
type Report = {
  reportVersion: 1;
  profile: "bidi-profile/v1";
  tool: "@velella/lateen/conformance";
  status: Status;
  summary: { pass: number; fail: number; unknown: number };
  pages: { name: string; status: Status; checks: Check[] }[];
  rules: { id: string; title: string; method: string }[];
};
type PageInput = { name: string; html?: string; url?: string };
type BidiModule = {
  BIDI_PROFILE_RULES: readonly Report["rules"][number][];
  runBidiProfile: (input: { pages: readonly PageInput[] }, options?: { browser?: Browser | null | undefined }) => Promise<Report>;
  bidiProfileMarkdown: (report: Report) => string;
};

const { BIDI_PROFILE_RULES, bidiProfileMarkdown, runBidiProfile } = await import("../src/conformance.ts") as unknown as BidiModule;
const fixture = (name: string): string => readFileSync(new URL(`../fixtures/bidi-profile/${name}`, import.meta.url), "utf8");
const manifest = JSON.parse(fixture("manifest.json")) as { version: 1; pass: Record<"fa" | "ar" | "he", string>; fail: Record<string, string> };
const schema = JSON.parse(readFileSync(new URL("../schema/bidi-profile-report.schema.json", import.meta.url), "utf8")) as object;
const validate = new Ajv2020({ strict: false }).compile(schema);

let browser: Browser | undefined;
try {
  browser = await chromium.launch();
} catch {
  browser = undefined;
}
const skip = browser === undefined ? "Chromium is not installed (npx playwright install chromium)" : false;
after(async () => browser?.close());

const check = (name: string, html: string): Promise<Report> => runBidiProfile({ pages: [{ name, html }] }, { browser });
const statusOf = (report: Report, rule: string): string | undefined =>
  report.pages[0]?.checks.find((candidate) => candidate.rule === rule)?.status;

test("the public conformance export exposes the bidi checker", async () => {
  const conformance = await import("../src/conformance.ts");
  assert.equal(typeof conformance.runBidiProfile, "function");
  assert.equal(typeof conformance.bidiProfileMarkdown, "function");
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { exports: Record<string, string | { types: string; default: string }> };
  const levels = JSON.parse(readFileSync(new URL("../api/levels.json", import.meta.url), "utf8")) as { stable: string[] };
  const docs = readFileSync(new URL("../site/bidi-profile.md", import.meta.url), "utf8");
  assert.deepEqual(pkg.exports["./conformance"], { types: "./dist/src/conformance.d.ts", default: "./dist/conformance.js" });
  assert.ok(levels.stable.includes("export:./conformance"));
  assert.match(docs, /@velella\/lateen\/conformance/);
  assert.match(docs, /runBidiProfile/);
  assert.match(docs, /bidiProfileMarkdown/);
  assert.match(docs, /permalink: \/bidi-profile\//);
});

test("the specification, rules, schema and fixtures freeze exactly the same stable IDs", () => {
  const spec = readFileSync(new URL("../spec/bidi-profile/v1.md", import.meta.url), "utf8");
  const defined = [...spec.matchAll(/\*\*(BP-\d{3})/g)].map((match) => match[1]);
  const ids = BIDI_PROFILE_RULES.map((rule) => rule.id);
  assert.deepEqual([...new Set(defined)].sort(), [...ids].sort());
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(Object.keys(manifest.fail).sort(), [...ids].sort());
  assert.deepEqual(Object.keys(manifest.pass).sort(), ["ar", "fa", "he"]);
  assert.equal(manifest.version, 1);
  assert.ok(BIDI_PROFILE_RULES.every((rule) => rule.title.length > 0 && rule.method.length > 0));
  assert.equal((schema as { properties: { profile: { const: string } } }).properties.profile.const, "bidi-profile/v1");
  assert.match(spec, /320 CSS pixels/);
  assert.match(spec, /JavaScript disabled/);
  assert.match(spec, /not a standard/i);
  assert.match(spec, /ReadinessStatus/);
  assert.doesNotMatch(spec, /Safina isolation/);
});

test("invalid public input is rejected before a browser starts", async () => {
  await assert.rejects(() => runBidiProfile({ pages: [] }, { browser: null }), /at least one page/);
  await assert.rejects(
    () => runBidiProfile({ pages: [{ name: "same", html: "one" }, { name: "same", html: "two" }] }, { browser: null }),
    /unique page names/,
  );
  await assert.rejects(() => runBidiProfile({ pages: [{ name: "bad", url: "javascript:alert(1)" }] }, { browser: null }), /http\(s\) URL/);
  await assert.rejects(
    () => runBidiProfile({ pages: [{ name: "credentials", url: "https://user:secret@example.com/" }] }, { browser: null }),
    /must not contain credentials/,
  );
  await assert.rejects(() => runBidiProfile({ pages: [{ name: "", html: "main" }] }, { browser: null }), /non-empty page name/);
  await assert.rejects(() => runBidiProfile({ pages: [{ name: "both", html: "main", url: "https://example.com/" }] }, { browser: null }), /exactly one/);
});

test("an unavailable browser is unknown, never a pass", async () => {
  const report = await runBidiProfile({ pages: [{ name: "plain", html: fixture(manifest.pass.fa) }] }, { browser: null });
  assert.equal(report.status, "unknown");
  assert.equal(report.summary.unknown, BIDI_PROFILE_RULES.length);
  assert.equal(report.summary.pass, 0);
  assert.ok(report.pages[0]?.checks.every((check) => check.status === "unknown" && /browser/i.test(check.message)));
  assert.equal(validate(report), true, JSON.stringify(validate.errors));
  assert.match(bidiProfileMarkdown(report), /unknown/);
});

for (const [language, file] of Object.entries(manifest.pass)) {
  test(`the passing ${language} non-Lateen corpus page satisfies every rule deterministically`, { skip }, async () => {
    const first = await check(language, fixture(file));
    const second = await check(language, fixture(file));
    assert.equal(first.status, "pass", JSON.stringify(first.pages[0]?.checks));
    assert.deepEqual(first.summary, { pass: BIDI_PROFILE_RULES.length, fail: 0, unknown: 0 });
    assert.deepEqual(first, second);
    assert.equal(validate(first), true, JSON.stringify(validate.errors));
    assert.match(bidiProfileMarkdown(first), /bidi-profile\/v1/);
  });
}

for (const rule of BIDI_PROFILE_RULES) {
  test(`${rule.id} fails its own conformance fixture`, { skip }, async () => {
    const file = manifest.fail[rule.id];
    assert.ok(file, `${rule.id} has a fail fixture`);
    const report = await check(rule.id, fixture(file));
    assert.equal(statusOf(report, rule.id), "fail", JSON.stringify(report.pages[0]?.checks));
    assert.equal(report.status, "fail");
    assert.equal(validate(report), true, JSON.stringify(validate.errors));
  });
}

test("an opposite-direction quotation cannot omit dir by hiding behind CSS", { skip }, async () => {
  const html = fixture(manifest.pass.fa).replace('lang="en" dir="ltr"', 'lang="en" style="direction: ltr; unicode-bidi: isolate"');
  const report = await check("css-quotation", html);
  assert.equal(statusOf(report, "BP-030"), "fail");
});

test("a time element rejects a malformed ISO time instead of trusting its date prefix", { skip }, async () => {
  const html = fixture(manifest.pass.fa).replace('datetime="2026-03-05"', 'datetime="2026-03-05Tnot-a-time"');
  const report = await check("bad-time", html);
  assert.equal(statusOf(report, "BP-041"), "fail");
});

test("checks measure the no-JavaScript baseline rather than script-repaired markup", { skip }, async () => {
  const html = fixture(manifest.pass.fa).replace("</body>", '<script>document.documentElement.dir = "ltr";</script></body>');
  const report = await check("no-js", html);
  assert.equal(report.status, "pass", JSON.stringify(report.pages[0]?.checks));
});

test("a page that cannot be loaded reports unknown checks without recording credentials or leaking a context", { skip }, async () => {
  const contexts = browser?.contexts().length;
  const report = await runBidiProfile({ pages: [{ name: "missing", url: "http://127.0.0.1:1/not-found" }] }, { browser });
  assert.equal(report.status, "unknown");
  assert.equal(report.summary.unknown, BIDI_PROFILE_RULES.length);
  assert.doesNotMatch(JSON.stringify(report), /127\.0\.0\.1:1/);
  assert.equal(browser?.contexts().length, contexts);
});

test("Markdown escapes hostile page names and rejects a stale report contract", async () => {
  const report = await runBidiProfile({ pages: [{ name: "x \\ | <SCRIPT>alert(1)</SCRIPT>\nnext", html: "plain" }] }, { browser: null });
  const markdown = bidiProfileMarkdown(report);
  assert.doesNotMatch(markdown, /<script>/i);
  assert.ok(markdown.includes("x \\\\ \\|"));
  assert.doesNotMatch(markdown, /x \|/);
  assert.doesNotMatch(markdown, /\nnext/);
  assert.throws(() => bidiProfileMarkdown({ ...report, reportVersion: 2 } as unknown as Report), /unsupported bidi profile report/);
});
