import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { Ajv2020 } from "ajv/dist/2020.js";
import { AxeBuilder } from "@axe-core/playwright";
import { chromium } from "playwright";
import { createDocsHealthDashboard, docsHealthDashboardJson, parseDocsHealthDashboard } from "../src/conformance.ts";
import { DOCS_HEALTH_STATUSES } from "../src/docs-health-dashboard.ts";
import { budgetChecks, publishDocsHealth } from "../scripts/docs-health-dashboard.ts";
import { build, root, serve, tempDir } from "./integration-helpers.ts";

type Mutable<T> = T extends readonly (infer I)[] ? Mutable<I>[] : T extends object ? { -readonly [K in keyof T]: Mutable<T[K]> } : T;
import type { ReportSet } from "@velella/mizzen/contracts";
const read = (path: string) => readFileSync(join(root, path), "utf8");
const fixture = () => JSON.parse(read("fixtures/docs-health-dashboard/report-set.json")) as Mutable<ReportSet>;
const revision = "0123abcd";
const source = `https://velella.sh/lateen/docs-health/${revision}/report-set.json`;
const json = `https://velella.sh/lateen/docs-health/${revision}/dashboard.json`;
const options = { revision, scope: "docs-en", source, json, asOf: "2026-12-08", maxAgeDays: 14 };
const artifact = await createDocsHealthDashboard({ ...options, report: fixture() });

const ajv = new Ajv2020({ strict: false });
test("the official ReportSet and shareable artifact are deterministic and schema-valid", async () => {
  const inputSchema = JSON.parse(read("node_modules/@velella/mizzen/schema/report-set.schema.json"));
  const outputSchema = JSON.parse(read("schema/docs-health-dashboard.schema.json"));
  assert.equal(ajv.validate(inputSchema, fixture()), true, JSON.stringify(ajv.errors));
  assert.equal(ajv.validate(outputSchema, artifact), true, JSON.stringify(ajv.errors));
  assert.equal(artifact.status, "fail");
  assert.deepEqual(artifact.summary, { pass: 10, fail: 2, unknown: 0, "not-run": 3, stale: 0, "not-applicable": 0 });
  assert.equal(artifact.cards.length, 5);
  const bytes = docsHealthDashboardJson(artifact);
  assert.equal(read("site/_data/docs-health-dashboard.json"), bytes);
  assert.equal(read(`site/docs-health/${revision}/dashboard.json`), bytes);
  assert.deepEqual(JSON.parse(read(`site/docs-health/${revision}/report-set.json`)), fixture());
  for (const card of artifact.cards) {
    assert.equal(card.evidence[0], source);
    for (const href of card.evidence) assert.ok(read(`site/docs-health/${revision}/${new URL(href).pathname.split("/").pop()}`));
  }
  const dir = tempDir("health-artifact-");
  await publishDocsHealth(fixture(), options.scope, revision, dir, options.asOf);
  assert.equal(readFileSync(join(dir, "_data/docs-health-dashboard.json"), "utf8"), bytes);
});

test("absent, partial, stale, inapplicable and unknown results never become healthy", async () => {
  const report = fixture();
  report.runs = report.runs.filter((run) => run.id !== "tests");
  const quality = report.runs.find((run) => run.id === "quality")!;
  quality.revision = "99999999";
  const budget = report.runs.find((run) => run.id === "budgets")!;
  budget.coverage = "partial";
  budget.checks[0]!.status = "unknown";
  const conformance = report.runs.find((run) => run.id === "conformance")!;
  delete conformance.evidence;
  const result = await createDocsHealthDashboard({ ...options, report, notApplicable: { conformance: ["visual"] } });
  assert.equal(result.status, "stale");
  const cards = Object.fromEntries(result.cards.map((card) => [card.id, card]));
  assert.equal(cards.tests!.status, "not-run");
  assert.equal(cards.quality!.status, "stale");
  assert.deepEqual(cards.quality!.evidence, [source]);
  assert.equal(cards.quality!.revision, undefined);
  assert.equal(cards.budgets!.checks[1]!.status, "unknown");
  assert.equal(cards.conformance!.checks[0]!.status, "unknown");
  assert.equal(cards.conformance!.checks[2]!.status, "not-applicable");
  const old = await createDocsHealthDashboard({ ...options, report: fixture(), asOf: "2027-01-01" });
  assert.equal(old.status, "stale");
  assert.ok(old.cards.every((card) => card.evidence.length === 1 && card.metrics.length === 0));
  const inapplicable = await createDocsHealthDashboard({ ...options, report: fixture(), asOf: "2027-01-01", notApplicable: { quality: ["a11y", "performance", "reader", "bidi"] } });
  assert.equal(inapplicable.cards[0]?.status, "not-applicable");
  assert.deepEqual(inapplicable.cards[0]?.evidence, [source]);
  const allPass = fixture();
  for (const run of allPass.runs) for (const check of run.checks) check.status = "passed";
  assert.equal((await createDocsHealthDashboard({ ...options, report: allPass })).status, "pass");
});

test("reject unsafe, malformed and contradictory artifacts", async () => {
  for (const invalid of [null, {}, { ...artifact, status: "pass" }, { ...artifact, json: "https://example.test/latest.json" }, { ...artifact, source: `https://user:pass@example.test/${revision}/a.json` }]) {
    assert.equal(parseDocsHealthDashboard(invalid), undefined);
  }
  const forged = structuredClone(artifact) as Mutable<typeof artifact>;
  forged.cards[0]!.evidence.push("javascript:alert(1)");
  assert.equal(parseDocsHealthDashboard(forged), undefined);
  const impossible = structuredClone(artifact) as Mutable<typeof artifact>;
  delete impossible.cards[0]!.revision;
  assert.equal(parseDocsHealthDashboard(impossible), undefined);
  const missing = structuredClone(artifact) as Mutable<typeof artifact>;
  missing.cards[1]!.checks.pop();
  assert.equal(parseDocsHealthDashboard(missing), undefined);
  const report = fixture();
  report.runs[0]!.evidence = ["https://user:pass@example.test/evidence"];
  await assert.rejects(createDocsHealthDashboard({ ...options, report }), /credentials/);
  await assert.rejects(createDocsHealthDashboard({ ...options, report: {} }), /official ReportSet/);
  await assert.rejects(createDocsHealthDashboard({ ...options, report: fixture(), source: "https://example.test/latest.json" }), /invalid docs health/);
});

test("budget adapter reports both byte and count breaches and refuses missing limits", () => {
  const result = budgetChecks({ commit: revision, tolerance: 10, totals: [], routes: [{ route: "/", classes: [
    { name: "js/chrome", raw: 100, gzip: 51, count: 2, budget: { gzip: 40, count: 1 } },
    { name: "css/base", raw: 100, gzip: 50, count: 1 },
  ] }] });
  assert.equal(result.checks[0]?.status, "failed");
  assert.equal(result.checks[1]?.status, "unknown");
  assert.equal(result.metrics[0]?.limit, 50);
});

const sample = "---\ntitle: Docs health\nlayout: doc\ntoc: false\n---\n\n::docs-health-dashboard\n";
const poisoned = fixture();
poisoned.runs[0]!.checks[0]!.detail = "<script>alert(1)</script> <img src=x onerror=alert(2)>";
const hostileArtifact = await createDocsHealthDashboard({ ...options, report: poisoned });
const site = build("integration", process.env, {
  "_data/docs-health-dashboard.json": docsHealthDashboardJson(hostileArtifact),
  "docs-health.md": sample,
  "fa/docs-health.md": sample,
  "missing-health.md": sample.replace("::docs-health-dashboard", "::docs-health-dashboard{from=missing}"),
  "invalid-health.md": sample.replace("::docs-health-dashboard", "::docs-health-dashboard{from=invalid}"),
  "_data/invalid.json": JSON.stringify({ ...artifact, status: "pass" }),
});

test("HTML matches the JSON and escapes hostile input; only component pages get its assets", () => {
  const doc = site.document("/docs-health/");
  const dashboard = doc.querySelector(".docs-health-dashboard")!;
  assert.equal(dashboard.getAttribute("data-status"), hostileArtifact.status);
  assert.equal(dashboard.getAttribute("data-revision"), revision);
  for (const status of DOCS_HEALTH_STATUSES) assert.equal(dashboard.querySelector(`[data-count=${status}] dd`)?.textContent, String(hostileArtifact.summary[status]));
  for (const card of hostileArtifact.cards) {
    const section = dashboard.querySelector(`[data-health-card=${card.id}]`)!;
    assert.equal(section.getAttribute("data-status"), card.status);
    assert.deepEqual([...section.querySelectorAll("[data-check]")].map((item) => [item.getAttribute("data-check"), item.getAttribute("data-status"), item.querySelector("p")?.textContent]), card.checks.map((item) => [item.id, item.status, item.message]));
    assert.deepEqual([...section.querySelectorAll("footer a")].map((link) => link.getAttribute("href")), card.evidence);
    assert.deepEqual([...section.querySelectorAll("[data-metric]")].map((item) => [item.getAttribute("data-metric"), item.getAttribute("data-value"), item.getAttribute("data-limit")]), card.metrics.map((metric) => [metric.id, String(metric.value), metric.limit === undefined ? null : String(metric.limit)]));
  }
  assert.equal(dashboard.querySelector("script,img"), null);
  assert.match(dashboard.textContent!, /<script>alert\(1\)<\/script>/);
  assert.ok(dashboard.querySelector(`a[href='${json}']`));
  for (const path of ["/missing-health/", "/invalid-health/"]) assert.ok(site.document(path).querySelector(".report-missing"));
  const normal = site.document("/guide/install/");
  const styles = (document: Document) => [...document.querySelectorAll("link[rel=stylesheet]")].map((item) => site.file(item.getAttribute("href")!.replace(/^\//, "")));
  assert.ok(styles(doc).some((css) => css.includes(".docs-health-dashboard")));
  assert.ok(!styles(normal).some((css) => css.includes(".docs-health-dashboard")));
});

test("the dashboard remains accessible in RTL, 400% reflow, forced colors and print without JS", async (context) => {
  const browser = await chromium.launch().catch(() => undefined);
  if (browser === undefined) return context.skip("Chromium is not installed");
  try {
    const server = await serve(site.out);
    const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 320, height: 800 }, colorScheme: "dark", reducedMotion: "reduce" });
    for (const path of ["/docs-health/", "/fa/docs-health/"]) {
      await page.goto(server.url + path);
      const dashboard = page.locator(".docs-health-dashboard");
      assert.equal(await dashboard.locator("[data-health-card]").count(), 5);
      assert.ok(await dashboard.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
      const first = dashboard.getByRole("link").first();
      await first.focus();
      assert.ok(await first.evaluate((el) => el === document.activeElement));
      await page.emulateMedia({ forcedColors: "active" });
      assert.ok(await first.isVisible());
      await page.emulateMedia({ media: "print" });
      assert.equal(await dashboard.locator("[data-check]:visible").count(), 15);
      await page.emulateMedia({ media: "screen", forcedColors: "none" });
    }
    const auditContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const audited = await auditContext.newPage();
    await audited.goto(server.url + "/fa/docs-health/");
    const results = await new AxeBuilder({ page: audited }).include(".docs-health-dashboard").analyze();
    assert.deepEqual(results.violations.map((item) => item.id), []);
  } finally {
    await browser.close();
  }
});
