import { h } from "preact";
import type { Component } from "@velella/mizzen/contracts";
import { t } from "../../i18n/index.ts";
import { icon } from "../../src/icon.ts";
import { dataAt, formatNumber } from "../../src/report.ts";
import { parseQualityReportEmbed } from "../../src/quality-report-embeds.ts";
import type { QualityReportEmbed, QualityReportMetric, QualityReportStatus } from "../../src/quality-report-embeds.ts";
import { ICONS } from "../status/index.ts";

export const directive = "quality-report-embeds";
export const DEFAULT_FROM = "quality-report";
export const OPTIONS = ["from", "format"] as const;

export type QualityReportEmbedsProps = {
  readonly from?: string;
  readonly format?: string;
};

function summary(artifact: QualityReportEmbed, lang: string): string {
  if (artifact.status === "pass") return t(lang, "quality_report_card_summary_pass", { pass: formatNumber(lang, artifact.summary.pass), total: formatNumber(lang, artifact.summary.total) });
  if (artifact.status === "fail") return t(lang, "quality_report_card_summary_fail", { fail: formatNumber(lang, artifact.summary.fail) });
  return t(lang, "quality_report_card_summary_unknown");
}

function tone(status: QualityReportStatus): "positive" | "negative" | "neutral" {
  return status === "pass" ? "positive" : status === "fail" ? "negative" : "neutral";
}

function statusLabel(metric: QualityReportMetric, lang: string): string {
  const status = t(lang, `quality_report_status_${metric.status}`);
  const needsSource = metric.status === "unknown" && metric.sourceStatus !== "unknown";
  if (!needsSource) return status;
  const source = metric.sourceStatus.replace("-", "_");
  return `${status} · ${t(lang, `quality_report_source_${source}`)}`;
}

function statusView(metric: QualityReportMetric, lang: string) {
  const variant = tone(metric.status);
  return h(
    "span",
    { class: `status status-${variant}` },
    h("span", { class: "status-icon", "aria-hidden": "true" }, icon({ node: ICONS[variant] })),
    h("span", { class: "status-label" }, statusLabel(metric, lang)),
  );
}

function card(artifact: QualityReportEmbed, from: string, lang: string) {
  return h(
    "section",
    { class: "quality-report-card", "data-report": from, "data-status": artifact.status, "aria-label": artifact.title },
    h(
      "header",
      { class: "quality-report-card-header" },
      h(
        "div",
        null,
        h("h2", null, artifact.title),
        artifact.source.scope === undefined ? null : h("p", null, t(lang, "quality_report_scope", { scope: artifact.source.scope })),
      ),
      h("a", { class: "quality-report-card-total", href: artifact.links.json }, h("strong", null, summary(artifact, lang))),
    ),
    h(
      "ul",
      { class: "quality-report-metrics" },
      ...artifact.metrics.map((metric) => h(
        "li",
        { "data-metric": metric.id, "data-source-status": metric.sourceStatus },
        h("span", { class: "quality-report-metric-name" }, metric.label, " ", h("code", { dir: "ltr" }, metric.check)),
        statusView(metric, lang),
        h(
          "span",
          { class: "quality-report-metric-links" },
          h("a", { href: metric.report }, t(lang, "quality_report_raw")),
          h("a", { href: metric.method }, t(lang, "quality_report_method")),
        ),
      )),
    ),
    h(
      "footer",
      { class: "quality-report-card-footer" },
      h(
        "span",
        null,
        artifact.source.date === undefined ? null : h("time", { datetime: artifact.source.date, dir: "ltr" }, artifact.source.date),
        artifact.source.date !== undefined && artifact.source.revision !== undefined ? " · " : null,
        artifact.source.revision === undefined ? null : h("code", { dir: "ltr" }, artifact.source.revision),
      ),
      h(
        "span",
        { class: "quality-report-artifact-links" },
        h("a", { href: artifact.links.json }, "JSON"),
        h("a", { href: artifact.links.svg }, "SVG"),
      ),
    ),
  );
}

function badge(artifact: QualityReportEmbed, from: string, lang: string) {
  const text = summary(artifact, lang);
  const variant = tone(artifact.status);
  return h(
    "a",
    {
      class: `quality-report-badge quality-report-badge-${artifact.status}`,
      href: artifact.links.json,
      "data-report": from,
      "data-status": artifact.status,
    },
    h("span", { class: "quality-report-badge-icon", "aria-hidden": "true" }, icon({ node: ICONS[variant] })),
    h("span", null, t(lang, "quality_report_badge")),
    h("strong", null, text),
  );
}

const qualityReportEmbeds: Component<QualityReportEmbedsProps> = ({ props, site, page }) => {
  const from = typeof props.from === "string" && props.from.trim() !== "" ? props.from.trim() : DEFAULT_FROM;
  const lang = page.lang;
  const artifact = parseQualityReportEmbed(dataAt(site, from));
  if (artifact === undefined) return h("p", { class: "report-missing", role: "note", "data-report": from }, t(lang, "report_missing", { name: from }));
  return props.format === "badge" ? badge(artifact, from, lang) : card(artifact, from, lang);
};

export default qualityReportEmbeds;
