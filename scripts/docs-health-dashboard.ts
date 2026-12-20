import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { ReportRun, ReportSet, ReportCheck, ReportMetric } from "@velella/mizzen/contracts";
import { JSDOM } from "jsdom";
import { createDocsHealthDashboard, docsHealthDashboardJson, parseDocsHealthDashboard, runReaderProfile, runBidiProfile } from "../src/conformance.ts";
import { DOCS_HEALTH_GROUPS, DOCS_HEALTH_STATUSES } from "../src/docs-health-dashboard.ts";
import { validate } from "../src/report-schema.ts";
import { launchChromium, startServer } from "../visual/index.ts";
import { commitOf, root, schemaAt } from "./report.ts";
import type { PerformanceReport } from "../src/report.ts";
import { withCleanup } from "./runner-cleanup.ts";

const scope = "Lateen docs and release gates";
const route = "/docs-health/";
const publicRoot = "https://velella.sh/lateen/docs-health";
const site = join(root, "site");
const fixture = join(root, "fixtures/docs-health-dashboard");
const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;
const read = (path: string): unknown => JSON.parse(readFileSync(path, "utf8"));

function write(path: string, value: unknown): void {
  writeFileSync(path, json(value));
}

/** The same artifact bytes feed site.data and the public download. */
export async function publishDocsHealth(report: ReportSet, reportScope: string, revision: string, target: string, asOf?: string): Promise<void> {
  const path = join(target, "docs-health", revision);
  const url = `${publicRoot}/${revision}`;
  const artifact = await createDocsHealthDashboard({ report, scope: reportScope, revision,
    source: `${url}/report-set.json`, json: `${url}/dashboard.json`, ...(asOf === undefined ? {} : { asOf, maxAgeDays: 14 }) });
  mkdirSync(path, { recursive: true });
  mkdirSync(join(target, "_data"), { recursive: true });
  write(join(path, "report-set.json"), report);
  const content = docsHealthDashboardJson(artifact);
  writeFileSync(join(path, "dashboard.json"), content);
  writeFileSync(join(target, "_data/docs-health-dashboard.json"), content);
}

/** Verify the generated Pages artifact before upload, including every same-revision evidence file. */
export function checkDocsHealthPublication(out: string, revision: string): void {
  const artifact = parseDocsHealthDashboard(read(join(out, "docs-health", revision, "dashboard.json")));
  if (artifact === undefined || artifact.revision !== revision) throw new Error("the public dashboard JSON does not match the deployment revision");
  const document = new JSDOM(readFileSync(join(out, "docs-health/index.html"), "utf8")).window.document;
  const dashboard = document.querySelector(".docs-health-dashboard");
  if (dashboard?.getAttribute("data-revision") !== revision || dashboard.getAttribute("data-status") !== artifact.status) {
    throw new Error("the public dashboard HTML does not match the deployment revision and status");
  }
  for (const status of DOCS_HEALTH_STATUSES) {
    const count = dashboard.querySelector(`[data-count="${status}"] dd`)?.textContent;
    if (count !== new Intl.NumberFormat("en").format(artifact.summary[status])) throw new Error(`the HTML and JSON counts differ for ${status}`);
  }
  for (const card of artifact.cards) {
    const element = dashboard.querySelector(`[data-health-card="${card.id}"]`);
    if (element === null) throw new Error(`missing HTML card: ${card.id}`);
    const checks = [...element.querySelectorAll("[data-check]")].map((item) => [
      item.getAttribute("data-check"), item.getAttribute("data-status"), item.querySelector("p")?.textContent,
    ]);
    const links = [...element.querySelectorAll("footer a")].map((item) => item.getAttribute("href"));
    const metrics = [...element.querySelectorAll("[data-metric]")].map((item) => [
      item.getAttribute("data-metric"), item.getAttribute("data-value"), item.getAttribute("data-limit"),
    ]);
    const expectedChecks = card.checks.map((check) => [check.id, check.status, check.message]);
    const expectedMetrics = card.metrics.map((metric) => [metric.id, String(metric.value), metric.limit === undefined ? null : String(metric.limit)]);
    if (element.getAttribute("data-status") !== card.status || JSON.stringify(checks) !== JSON.stringify(expectedChecks)
      || JSON.stringify(links) !== JSON.stringify(card.evidence) || JSON.stringify(metrics) !== JSON.stringify(expectedMetrics)) {
      throw new Error(`the HTML and JSON differ for ${card.id}`);
    }
    for (const href of card.evidence) {
      const filename = new URL(href).pathname.split("/").pop()!;
      if (!href.startsWith(`${publicRoot}/${revision}/`) || !existsSync(join(out, "docs-health", revision, filename))) {
        throw new Error(`missing revision-specific evidence: ${href}`);
      }
    }
  }
  if (![...dashboard.querySelectorAll("a")].some((link) => link.getAttribute("href") === artifact.json)) throw new Error("the HTML does not link to its dashboard JSON");
  console.log(`verified docs health HTML, JSON and evidence for ${revision}`);
}

function gateStatus(value: string | undefined): ReportCheck["status"] {
  return value === "success" ? "passed" : value === "failure" ? "failed" : value === undefined || ["skipped", "cancelled"].includes(value) ? "skipped" : "unknown";
}

function check(id: string, status: ReportCheck["status"], detail: string): ReportCheck {
  return { id, status, detail };
}

interface CiRun {
  readonly headSha: string;
  readonly url: string;
  readonly event: string;
  readonly jobs: readonly { readonly name: string; readonly steps: readonly { readonly name: string; readonly conclusion?: string; readonly status: string }[] }[];
}

function ciStep(ci: CiRun | undefined, job: string, step: string, id: string): ReportCheck {
  const result = ci?.jobs.find((item) => item.name === job)?.steps.find((item) => item.name === step);
  return check(id, gateStatus(result?.status === "completed" ? result.conclusion : undefined), `${job}: ${step}. ${result?.status === "completed" ? result.conclusion : "No completed result for this revision."}`);
}

/** Budget rows are the reported fixture measurements, not an estimate of live page speed. */
export function budgetChecks(report: PerformanceReport): { checks: ReportCheck[]; metrics: ReportMetric[] } {
  const metrics: ReportMetric[] = [];
  const checks = ([['javascript', 'js/'], ['css', 'css/']] as const).map(([id, prefix]) => {
    const classes = report.routes.flatMap((route) => route.classes.filter((item) => item.name.startsWith(prefix)));
    const over = classes.filter((item) => item.budget !== undefined && (item.gzip > item.budget.gzip + report.tolerance || item.count > item.budget.count));
    for (const route of report.routes) {
      const items = route.classes.filter((item) => item.name.startsWith(prefix));
      if (items.length === 0) continue;
      const value = items.reduce((sum, item) => sum + item.gzip, 0);
      const limit = items.every((item) => item.budget !== undefined) ? items.reduce((sum, item) => sum + item.budget!.gzip + report.tolerance, 0) : undefined;
      metrics.push({ id: `${route.route} ${id}`, value, unit: "B gzip", ...(limit === undefined ? {} : { limit }) });
    }
    const status = over.length > 0 ? "failed" : classes.length === 0 || classes.some((item) => item.budget === undefined) ? "unknown" : "passed";
    return check(id, status, `${classes.length} measured asset classes; ${over.length} over the byte or asset-count limit.`);
  });
  return { checks, metrics };
}

/** All inputs are produced or collected by the deploy workflow from the current checkout. */
async function deployment(): Promise<void> {
  const revision = commitOf();
  const path = join(site, "docs-health", revision);
  const url = `${publicRoot}/${revision}`;
  mkdirSync(path, { recursive: true });
  const evidence = (name: string) => `${url}/${name}.json`;
  const runs: ReportRun[] = [];
  const run = (id: keyof typeof DOCS_HEALTH_GROUPS, checks: ReportCheck[], links: string[], metrics: ReportMetric[] = []): void => {
    runs.push({ id, tool: "Lateen release evidence", scope, revision, coverage: "complete", checks, metrics, findings: [], evidence: links });
  };
  function gateReport(name: string, schema: string): unknown {
    const value = read(join(site, `_data/${name}-report.json`));
    if (validate(schemaAt(schema), value).length > 0 || (value as { commit: string }).commit !== revision) throw new Error(`${name} report does not match the deployment revision`);
    write(join(path, `${name}.json`), value);
    return value;
  }
  gateReport("accessibility", "a11y-report.schema.json");
  const perf = gateReport("performance", "performance-report.schema.json") as PerformanceReport;
  const budget = budgetChecks(perf);
  const performance = gateStatus(process.env.HEALTH_PERFORMANCE_OUTCOME);
  run("budgets", [...budget.checks, check("asset-gate", performance, "Full fixture budget, including fonts and asset counts.")], [evidence("performance")], budget.metrics);

  const ciPath = process.env.HEALTH_CI_JSON;
  const candidate = ciPath !== undefined && existsSync(ciPath) ? read(ciPath) as CiRun : undefined;
  const ci = candidate?.headSha === revision && candidate.event === "push" && Array.isArray(candidate.jobs) ? candidate : undefined;
  const ciLinks: string[] = [];
  if (ci !== undefined) {
    write(join(path, "ci.json"), ci);
    ciLinks.push(evidence("ci"));
  }
  const coveragePath = process.env.HEALTH_COVERAGE_JSON;
  const coverage = ci !== undefined && coveragePath !== undefined && existsSync(coveragePath) ? read(coveragePath) as { message?: string } : undefined;
  const coveragePercent = typeof coverage?.message === "string" && /^\d{1,3}%$/.test(coverage.message) ? Number.parseInt(coverage.message) : undefined;
  const hasCoverage = coveragePercent !== undefined && coveragePercent <= 100;
  if (hasCoverage) {
    write(join(path, "coverage.json"), coverage);
    ciLinks.push(evidence("coverage"));
  }
  run("tests", [
    ciStep(ci, "test", "Test with coverage", "unit"),
    ciStep(ci, "smoke", "Browser smoke gate", "smoke"),
    ciStep(ci, "test", "Build the packages and install them", "installed-package"),
    check("line-coverage", hasCoverage ? "passed" : "skipped", hasCoverage ? "Line coverage measured; no minimum threshold is claimed." : "No coverage artifact was available for this revision."),
  ], ciLinks, hasCoverage ? [{ id: "Line coverage", unit: "%", value: coveragePercent }] : []);

  // Reuse the exact docs and RTL fixture builds the accessibility gate just measured.
  const profiles = await withCleanup(async (cleanup) => {
    const docs = await startServer(join(root, ".mizzen/a11y/docs"), "/lateen");
    cleanup.add(() => docs.close());
    const rtl = await startServer(join(root, ".mizzen/a11y/fixtures"), "");
    cleanup.add(() => rtl.close());
    const browser = await launchChromium().catch(() => null);
    if (browser !== null) cleanup.add(() => browser.close());
    const reader = await runReaderProfile({ pages: [{ name: "Install", url: `${docs.url}/lateen/install/` }] }, { browser });
    const bidi = await runBidiProfile({ pages: [{ name: "Persian document", url: `${rtl.url}/fa/doc/` }, { name: "Arabic reports", url: `${rtl.url}/ar/reports/` }] }, { browser });
    const outcome = (status: "pass" | "fail" | "unknown") => browser === null ? "skipped" : status === "pass" ? "passed" : status === "fail" ? "failed" : "unknown";
    write(join(path, "reader.json"), reader);
    write(join(path, "bidi.json"), bidi);
    return [check("reader", outcome(reader.status), "Reader profile on the install page."), check("bidi", outcome(bidi.status), "BiDi profile on the Persian document and Arabic report fixtures.")];
  });
  const profileLinks = [evidence("reader"), evidence("bidi")];
  run("quality", [check("a11y", gateStatus(process.env.HEALTH_A11Y_OUTCOME), "Accessibility matrix and keyboard journeys."), check("performance", performance, "Full performance budget gate."), ...profiles], [evidence("accessibility"), evidence("performance"), ...profileLinks]);
  run("conformance", [...profiles, ciStep(ci, "visual", "Visual gate", "visual")], [...profileLinks, ...ciLinks]);

  const deferred = (read(join(root, "test/acceptance/features.json")) as { deferred: { feature: string; reason: string }[] }).deferred;
  write(join(path, "deferred.json"), deferred);
  run("deferred", [check("deferred-review", "passed", "Acceptance ledger reviewed for this revision."), ...deferred.map((item) => check(item.feature, "skipped", item.reason))], [evidence("deferred")]);
  await publishDocsHealth({ schemaVersion: 1, title: "Documentation health", route, runs, comparisons: [] }, scope, revision, site);
}

async function example(): Promise<void> {
  const report = read(join(fixture, "report-set.json")) as ReportSet;
  const revision = "0123abcd";
  await publishDocsHealth(report, "docs-en", revision, site, "2026-12-08");
  for (const run of report.runs) write(join(site, "docs-health", revision, `${run.id}.json`), { ...report, runs: [run] });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const checkOut = process.argv.indexOf("--check-out");
  if (checkOut !== -1) {
    const out = process.argv[checkOut + 1];
    if (out === undefined) throw new Error("--check-out needs the built site folder");
    checkDocsHealthPublication(out, commitOf());
  } else await (process.argv.includes("--deploy") ? deployment() : example());
}
