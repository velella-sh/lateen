import { h } from "preact";
import type { Component } from "@velella/mizzen/contracts";
import { t } from "../../i18n/index.ts";
import { icon } from "../../src/icon.ts";
import { dataAt, formatNumber } from "../../src/report.ts";
import { DOCS_HEALTH_STATUSES, parseDocsHealthDashboard, type DocsHealthCard } from "../../src/docs-health-dashboard.ts";
import type { PublicReportProfileStatus } from "../../src/conformance.ts";
import { ICONS } from "../status/index.ts";

export const directive = "docs-health-dashboard";
export const DEFAULT_FROM = "docs-health-dashboard";
export const OPTIONS = ["from"] as const;
export type DocsHealthDashboardProps = { readonly from?: string };

const CHECK_LABELS: Readonly<Record<string, string>> = {
  a11y: "accessibility", performance: "performance", reader: "reader", bidi: "bidi",
  unit: "unit", smoke: "smoke", "installed-package": "installed_package", "line-coverage": "line_coverage",
  javascript: "javascript", css: "css", visual: "visual", "deferred-review": "deferred_review", "asset-gate": "asset_gate",
};

function statusLabel(lang: string, status: PublicReportProfileStatus): string {
  return t(lang, `docs_health_status_${status.replaceAll("-", "_")}`);
}

function statusChip(lang: string, status: PublicReportProfileStatus) {
  const tone = status === "pass" ? "positive" : status === "fail" ? "negative" : status === "stale" ? "caution" : "neutral";
  return h("span", { class: `status status-${tone}`, "data-health-status": status },
    h("span", { class: "status-icon", "aria-hidden": "true" }, icon({ node: ICONS[tone] })),
    h("span", { class: "status-label" }, statusLabel(lang, status)),
  );
}

function cardView(card: DocsHealthCard, lang: string) {
  const title = t(lang, `docs_health_group_${card.id}`);
  return h("section", { class: "docs-health-card", "aria-label": title, "data-health-card": card.id, "data-status": card.status },
    h("header", { class: "docs-health-card-header" }, h("h3", null, title), statusChip(lang, card.status)),
    h("ul", { class: "docs-health-checks" }, ...card.checks.map((check) => h("li", { "data-check": check.id, "data-status": check.status },
      h("div", { class: "docs-health-check-header" }, h("strong", null, h("bdi", null, Object.hasOwn(CHECK_LABELS, check.id) ? t(lang, `docs_health_check_${CHECK_LABELS[check.id]}`) : check.id)), statusChip(lang, check.status)),
      h("p", { dir: "auto" }, check.message),
    ))),
    card.metrics.length === 0 ? null : h("dl", { class: "docs-health-metrics" }, ...card.metrics.flatMap((metric) => [
      h("dt", null, h("bdi", null, metric.id)),
      h("dd", { "data-metric": metric.id, "data-value": metric.value, "data-limit": metric.limit }, h("bdi", null, String(metric.value), " ", metric.unit,
        metric.limit === undefined ? null : ` / ${metric.limit} ${metric.unit}`)),
    ])),
    h("footer", { class: "docs-health-evidence" }, ...card.evidence.map((href, index) => {
      const file = new URL(href).pathname.split("/").pop();
      const label = index === 0 ? t(lang, "docs_health_source") : file?.endsWith(".json") ? file : t(lang, "docs_health_evidence", { number: formatNumber(lang, index) });
      return h("a", { href }, h("bdi", null, label));
    })),
  );
}

const docsHealthDashboard: Component<DocsHealthDashboardProps> = ({ props, site, page }) => {
  const from = typeof props.from === "string" && props.from.trim() !== "" ? props.from.trim() : DEFAULT_FROM;
  const lang = page.lang;
  const artifact = parseDocsHealthDashboard(dataAt(site, from));
  if (artifact === undefined) return h("p", { class: "report-missing", role: "note" }, t(lang, "report_missing", { name: from }));
  return h("section", { class: "docs-health-dashboard", "aria-label": t(lang, "docs_health_title"), "data-revision": artifact.revision, "data-status": artifact.status },
    h("div", { class: "docs-health-snapshot" },
      h("header", { class: "docs-health-card-header" }, h("h2", null, t(lang, "docs_health_title")), statusChip(lang, artifact.status)),
      h("dl", { class: "docs-health-counts" }, ...DOCS_HEALTH_STATUSES.map((status) => h("div", { "data-count": status },
        h("dt", null, statusLabel(lang, status)), h("dd", null, formatNumber(lang, artifact.summary[status])),
      ))),
      h("footer", { class: "docs-health-meta" },
        h("span", null, h("bdi", null, artifact.scope), " · ", h("code", { dir: "ltr" }, artifact.revision),
          artifact.asOf === undefined ? null : [" · ", h("time", { datetime: artifact.asOf, dir: "ltr" }, artifact.asOf)]),
        h("a", { href: artifact.json }, t(lang, "docs_health_json")),
      ),
    ),
    h("div", { class: "docs-health-grid" }, ...artifact.cards.map((card) => cardView(card, lang))),
  );
};

export default docsHealthDashboard;
