import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { ComponentProps } from "@velella/mizzen/contracts";
import type { ReportSet } from "@velella/mizzen/contracts";
import { runPublicReportProfile } from "../src/conformance.ts";
import { createQualityReportEmbed } from "../src/quality-report-embeds.ts";
import type { QualityReportEmbed, QualityReportMetricSource } from "../src/quality-report-embeds.ts";
import { pageIn, render, siteWith, text } from "./report-test-helpers.ts";

const read = (name: string): unknown => JSON.parse(readFileSync(new URL(`../fixtures/quality-report-embeds/${name}`, import.meta.url), "utf8"));
const manifest = read("manifest.json") as {
  scope: string;
  revision: string;
  checks: string[];
  asOf: string;
  maxAgeDays: number;
  run: string;
  links: { json: string; svg: string };
};
const sources = read("sources.json") as QualityReportMetricSource[];

async function artifact(): Promise<QualityReportEmbed> {
  const report = await runPublicReportProfile({ ...manifest, report: read("report-set.json") as ReportSet });
  return createQualityReportEmbed({ report, run: manifest.run, metrics: sources, links: manifest.links });
}

async function renderEmbed(data: Readonly<Record<string, unknown>>, props: Record<string, string> = {}, lang = "en") {
  const { default: component } = await import("../components/quality-report-embeds/index.ts");
  return render(component({ props, site: siteWith(data), page: pageIn(lang), html: "" } as unknown as ComponentProps<Record<string, string>>));
}

test("the card links every metric to its raw report and measurement method with no assets", async () => {
  const value = await artifact();
  const doc = await renderEmbed({ "quality-report": value });
  const section = doc.querySelector("section.quality-report-card");
  assert.equal(section?.getAttribute("aria-label"), value.title);
  assert.equal(section?.getAttribute("data-status"), "pass");
  assert.equal(doc.querySelectorAll(".quality-report-metrics > li").length, 4);
  for (const metric of value.metrics) {
    const row = [...doc.querySelectorAll(".quality-report-metrics > li")].find((item) => item.getAttribute("data-metric") === metric.id);
    assert.ok(row, metric.id);
    assert.match(text(row), /Pass/);
    assert.equal(row.querySelector(`a[href="${metric.report}"]`)?.textContent, "Raw report");
    assert.equal(row.querySelector(`a[href="${metric.method}"]`)?.textContent, "Measurement method");
  }
  assert.equal(doc.querySelector("script, link[rel=stylesheet], img"), null);
  assert.equal(doc.querySelector(".quality-report-artifact-links a[href$='.json']")?.textContent, "JSON");
  assert.equal(doc.querySelector(".quality-report-artifact-links a[href$='.svg']")?.textContent, "SVG");
});

test("the compact badge links to the JSON artifact and says the result in words", async () => {
  const value = await artifact();
  const doc = await renderEmbed({ "quality-report": value }, { format: "badge" });
  const badge = doc.querySelector("a.quality-report-badge");
  assert.equal(badge?.getAttribute("href"), value.links.json);
  assert.equal(badge?.getAttribute("aria-label"), null);
  assert.match(text(doc), /Quality/);
  assert.match(text(doc), /4 \/ 4 passing/);
});

test("missing, malformed and unsafe artifacts render a note instead of success", async () => {
  const value = await artifact();
  for (const data of [
    {},
    { "quality-report": { ...value, artifactVersion: 2 } },
    { "quality-report": { ...value, summary: { pass: 4, fail: 0, unknown: 0, total: 4 }, metrics: [] } },
  ]) {
    const doc = await renderEmbed(data);
    assert.equal(doc.querySelector(".report-missing")?.getAttribute("role"), "note");
    assert.match(text(doc), /no quality-report report/);
    assert.equal(doc.querySelector(".quality-report-card"), null);
  }
});

test("stale data is visibly unknown and retains its source state", async () => {
  const value = await artifact();
  const stale = {
    ...value,
    status: "unknown",
    summary: { pass: 3, fail: 0, unknown: 1, total: 4 },
    metrics: value.metrics.map((metric) => metric.id === "bidi" ? { ...metric, status: "unknown", sourceStatus: "stale", message: "The result is stale." } : metric),
  };
  const doc = await renderEmbed({ "quality-report": stale });
  const row = doc.querySelector("[data-metric=bidi]");
  assert.equal(row?.getAttribute("data-source-status"), "stale");
  assert.match(text(row as unknown as Element), /Unknown · stale/);
  assert.equal(doc.querySelector(".quality-report-card")?.getAttribute("data-status"), "unknown");
  assert.match(text(doc), /Unknown current result/);
});

test("RTL text is translated while check IDs and revisions stay left to right", async () => {
  const value = await artifact();
  const doc = await renderEmbed({ "quality-report": value }, {}, "fa");
  assert.match(text(doc), /موفق/);
  assert.match(text(doc), /گزارش خام/);
  assert.ok([...doc.querySelectorAll("code")].every((code) => code.getAttribute("dir") === "ltr"));
  assert.match(text(doc), /۴ \/ ۴/);
});

test("hostile strings stay text and unsupported source URLs are rejected", async () => {
  const value = await artifact();
  const hostile = {
    ...value,
    title: "<script>alert(1)</script>",
    metrics: value.metrics.map((metric, index) => index === 0 ? { ...metric, label: "<img src=x onerror=alert(1)>" } : metric),
  };
  const doc = await renderEmbed({ "quality-report": hostile });
  assert.equal(doc.querySelector("script, img"), null);
  assert.match(text(doc), /<script>alert\(1\)<\/script>/);
  assert.match(text(doc), /<img src=x onerror=alert\(1\)>/);

  const unsafe = { ...value, metrics: value.metrics.map((metric, index) => index === 0 ? { ...metric, report: "javascript:alert(1)" } : metric) };
  const rejected = await renderEmbed({ "quality-report": unsafe });
  assert.ok(rejected.querySelector(".report-missing"));
  assert.equal(rejected.querySelector("a"), null);
});
