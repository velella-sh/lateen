import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Ajv2020 } from "ajv/dist/2020.js";
import type { ReportSet } from "@velella/mizzen/contracts";
import type { QualityReportEmbed, QualityReportMetricSource } from "../src/quality-report-embeds.ts";
import { runPublicReportProfile } from "../src/conformance.ts";
import { validate } from "../src/report-schema.ts";

const fixture = (name: string): string => readFileSync(new URL(`../fixtures/quality-report-embeds/${name}`, import.meta.url), "utf8");
const manifest = JSON.parse(fixture("manifest.json")) as {
  report: string;
  sources: string;
  scope: string;
  revision: string;
  checks: string[];
  asOf: string;
  maxAgeDays: number;
  run: string;
  links: { json: string; svg: string };
};
const source = JSON.parse(fixture(manifest.report)) as ReportSet;
const sources = JSON.parse(fixture(manifest.sources)) as QualityReportMetricSource[];
type Mutable<T> = T extends readonly (infer Item)[] ? Mutable<Item>[] : T extends object ? { -readonly [Key in keyof T]: Mutable<T[Key]> } : T;
type MutableReportSet = Mutable<ReportSet>;
const cloneSource = (): MutableReportSet => structuredClone(source) as MutableReportSet;
const officialSchema = JSON.parse(readFileSync(new URL("../node_modules/@velella/mizzen/schema/report-set.schema.json", import.meta.url), "utf8"));
const outputSchema = JSON.parse(readFileSync(new URL("../schema/quality-report-embed.schema.json", import.meta.url), "utf8")) as object;
const ajv = new Ajv2020({ strict: false });
const validateOutput = ajv.compile(outputSchema);

async function profile(report: ReportSet = source, asOf = manifest.asOf) {
  return runPublicReportProfile({
    report,
    scope: manifest.scope,
    revision: manifest.revision,
    checks: manifest.checks,
    asOf,
    maxAgeDays: manifest.maxAgeDays,
  });
}

test("the frozen fixture creates one schema-valid artifact from the official public reports", async () => {
  assert.deepEqual(validate(officialSchema, source), []);
  const { createQualityReportEmbed } = await import("../src/quality-report-embeds.ts");
  const artifact = createQualityReportEmbed({ report: await profile(), run: manifest.run, metrics: sources, links: manifest.links });
  assert.equal(artifact.profile, "quality-report-embeds/v1");
  assert.equal(artifact.status, "pass");
  assert.deepEqual(artifact.summary, { pass: 4, fail: 0, unknown: 0, total: 4 });
  assert.deepEqual(artifact.metrics.map((metric) => metric.id), ["a11y", "performance", "reader", "bidi"]);
  assert.deepEqual(validate(outputSchema, artifact), []);
  assert.equal(validateOutput(artifact), true, JSON.stringify(validateOutput.errors));
  assert.deepEqual(createQualityReportEmbed({ report: await profile(), run: manifest.run, metrics: sources, links: manifest.links }), artifact);
});


test("JSON, card SVG and badge SVG come from the same artifact without external assets", async () => {
  const { createQualityReportEmbed, qualityReportEmbedJson, qualityReportEmbedSvg } = await import("../src/quality-report-embeds.ts");
  const artifact = createQualityReportEmbed({ report: await profile(), run: manifest.run, metrics: sources, links: manifest.links });
  const json = qualityReportEmbedJson(artifact);
  assert.deepEqual(JSON.parse(json), artifact);
  assert.equal(json, `${JSON.stringify(artifact, null, 2)}\n`);

  const card = qualityReportEmbedSvg(artifact);
  assert.match(card, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(card, /role="img" aria-labelledby="quality-report-title quality-report-description"/);
  assert.match(card, /@media \(prefers-color-scheme: dark\)/);
  assert.match(card, /#fbfbfd/);
  assert.match(card, /#2b2935/);
  for (const metric of artifact.metrics) {
    assert.ok(card.includes(metric.label));
    assert.ok(card.includes(`href="${metric.report}"`));
    assert.ok(card.includes(`href="${metric.method}"`));
  }
  assert.doesNotMatch(card, /<script|foreignObject|https?:\/\/[^\s"]+\.(?:woff2?|png|jpe?g)/);

  const badge = qualityReportEmbedSvg(artifact, { format: "badge" });
  assert.match(badge, /4 \/ 4 passing/);
  assert.ok(badge.includes(`href="${artifact.links.json}"`));
  assert.notEqual(badge, card);
});


test("failure, missing, stale and not-run results never display as passes", async () => {
  const { createQualityReportEmbed } = await import("../src/quality-report-embeds.ts");
  const failed = cloneSource();
  failed.runs[0]!.checks[3]!.status = "failed";
  const failedArtifact = createQualityReportEmbed({ report: await profile(failed), run: manifest.run, metrics: sources, links: manifest.links });
  assert.equal(failedArtifact.status, "fail");
  assert.equal(failedArtifact.metrics[3]?.status, "fail");
  assert.equal(failedArtifact.summary.pass, 3);

  const missing = cloneSource();
  missing.runs[0]!.checks = missing.runs[0]!.checks.filter((check) => check.id !== "bidi");
  const missingArtifact = createQualityReportEmbed({ report: await profile(missing), run: manifest.run, metrics: sources, links: manifest.links });
  assert.equal(missingArtifact.metrics[3]?.sourceStatus, "not-run");
  assert.equal(missingArtifact.metrics[3]?.status, "unknown");
  assert.equal(missingArtifact.status, "unknown");
  assert.equal(missingArtifact.summary.pass, 3);

  const staleArtifact = createQualityReportEmbed({ report: await profile(source, "2027-01-01"), run: manifest.run, metrics: sources, links: manifest.links });
  assert.ok(staleArtifact.metrics.every((metric) => metric.status === "unknown" && metric.sourceStatus === "stale"));
  assert.equal(staleArtifact.status, "unknown");
  assert.equal(staleArtifact.summary.pass, 0);

  const absentRun = createQualityReportEmbed({ report: await profile(), run: "absent", metrics: sources, links: manifest.links });
  assert.ok(absentRun.metrics.every((metric) => metric.status === "unknown" && metric.sourceStatus === "missing"));
});

test("unsafe URLs, ambiguous metrics and unsupported input contracts are rejected", async () => {
  const { createQualityReportEmbed } = await import("../src/quality-report-embeds.ts");
  const input = { report: await profile(), run: manifest.run, metrics: sources, links: manifest.links };
  assert.throws(() => createQualityReportEmbed({ ...input, report: {} as never }), /public-report-profile\/v1/);
  assert.throws(() => createQualityReportEmbed({ ...input, metrics: sources.slice(1) }), /exactly four/);
  assert.throws(() => createQualityReportEmbed({ ...input, metrics: [sources[0]!, sources[0]!, sources[1]!, sources[2]!] }), /bidi metric source/);
  for (const report of ["javascript:alert(1)", "https://user:secret@example.test/report.json"]) {
    const hostile = sources.map((source) => ({ ...source }));
    hostile[0]!.report = report;
    assert.throws(() => createQualityReportEmbed({ ...input, metrics: hostile }), /HTTPS without credentials|valid/);
  }
  assert.throws(() => createQualityReportEmbed({ ...input, links: { ...manifest.links, json: "http://example.test/card.json" } }), /HTTPS/);
});

test("untrusted artifact JSON is validated and cannot forge a passing summary", async () => {
  const { createQualityReportEmbed, parseQualityReportEmbed } = await import("../src/quality-report-embeds.ts");
  const artifact = createQualityReportEmbed({ report: await profile(), run: manifest.run, metrics: sources, links: manifest.links });
  assert.deepEqual(parseQualityReportEmbed(artifact), artifact);
  assert.equal(parseQualityReportEmbed(null), undefined);
  assert.equal(parseQualityReportEmbed({ ...artifact, artifactVersion: 2 }), undefined);
  assert.equal(parseQualityReportEmbed({ ...artifact, summary: { ...artifact.summary, unknown: 4, pass: 0 } }), undefined);
  assert.equal(parseQualityReportEmbed({ ...artifact, metrics: artifact.metrics.slice(0, 3) }), undefined);
  const stalePass = structuredClone(artifact) as Mutable<QualityReportEmbed>;
  stalePass.metrics[0]!.sourceStatus = "stale";
  assert.equal(parseQualityReportEmbed(stalePass), undefined);
  const unsafe = structuredClone(artifact) as Mutable<QualityReportEmbed>;
  unsafe.metrics[0]!.report = "javascript:alert(1)";
  assert.equal(parseQualityReportEmbed(unsafe), undefined);
});


test("SVG and JSON escape hostile text and refuse unsafe direct artifacts", async () => {
  const { createQualityReportEmbed, qualityReportEmbedJson, qualityReportEmbedSvg } = await import("../src/quality-report-embeds.ts");
  const hostileSource = cloneSource();
  hostileSource.title = "</title><script>alert(1)</script>";
  const hostileMetrics = sources.map((metric) => ({ ...metric }));
  hostileMetrics[0]!.label = "<img src=x onerror=alert(1)> & accessibility";
  const artifact = createQualityReportEmbed({ report: await profile(hostileSource), run: manifest.run, metrics: hostileMetrics, links: manifest.links });
  const svg = qualityReportEmbedSvg(artifact);
  assert.doesNotMatch(svg, /<script|<img/i);
  assert.ok(svg.includes("&lt;/title&gt;&lt;script&gt;"));
  assert.ok(svg.includes("&lt;img src=x onerror=alert(1)&gt; &amp; accessibility"));
  assert.equal(JSON.parse(qualityReportEmbedJson(artifact)).title, hostileSource.title);

  const unsafe = structuredClone(artifact) as Mutable<QualityReportEmbed>;
  unsafe.metrics[0]!.report = "javascript:alert(1)";
  assert.throws(() => qualityReportEmbedSvg(unsafe), /invalid quality report embed/);
  assert.throws(() => qualityReportEmbedJson(unsafe), /invalid quality report embed/);
});
