import { h } from "preact";
import type { Component } from "@velella/mizzen/contracts";
import { patternOf, t } from "../../i18n/index.ts";
import { isReviewDate, migrationReport, SOURCES, STATUSES, type MigrationEntry } from "../../src/migration-report.ts";
import { formatNumber, reportAt } from "../../src/report.ts";
import { baseOf, safeHref, withBase } from "../../src/url.ts";

export const directive = "migration-report-page";
export type MigrationReportPageProps = { readonly from?: string; readonly snapshot?: string; readonly examples?: string };

const sourceNames = { material: "Material for MkDocs", nextra: "Nextra" };

function entryView(entry: MigrationEntry, lang: string, base: string, evidenceRoot: string | undefined) {
  const label = (key: string) => t(lang, `migration_report_${key}`);
  const evidence = evidenceRoot !== undefined && entry.evidence ? `${evidenceRoot}/${entry.source}/` : undefined;
  const before = evidence === undefined ? entry.upstream : `${evidence}#${entry.id}-before`;
  const after = entry.status === "gap" ? undefined : evidence === undefined ? entry.alternative : `${evidence}#${entry.id}-after`;
  const link = (href: string | undefined, key: string) => href === undefined ? null : h("a", { href: withBase(base, href) }, label(key));

  return h("li", { "data-source": entry.source, "data-status": entry.status },
    h("div", { class: "migration-report-row" },
      h("div", null, h("small", { dir: "ltr" }, sourceNames[entry.source]), h("h3", null, h("bdi", null, entry.name))),
      h("span", { class: "migration-report-status" }, label(entry.status)),
    ),
    entry.reason === undefined ? null : h("p", { dir: "auto" }, entry.reason),
    h("div", { class: "migration-report-links" },
      link(before, "before"), link(after, "after"),
      evidence === undefined ? h("span", null, label("no_evidence")) : link(`${evidence}#${entry.id}-accuracy`, "accuracy"),
    ),
  );
}

const migrationReportPage: Component<MigrationReportPageProps> = ({ props, page, site }) => {
  const lang = page.lang;
  const label = (key: string) => t(lang, `migration_report_${key}`);
  const snapshot = isReviewDate(props.snapshot) ? props.snapshot : undefined;
  const readReport = (source: string) => snapshot === undefined ? undefined : reportAt(site, `migration-audit/${snapshot}/${source}`, undefined);
  const report = migrationReport(reportAt(site, props.from ?? "migration", undefined), { material: readReport("material"), nextra: readReport("nextra") }, snapshot);
  if (report === undefined) return h("p", { role: "note" }, label("missing"));

  const examples = safeHref(props.examples ?? "/migrate/evidence/");
  const evidenceRoot = snapshot !== undefined && examples !== undefined && !/[?#]/.test(examples)
    ? `${examples.replace(/\/$/, "")}/${snapshot}` : undefined;
  const statuses = STATUSES.filter((status) => status !== "unknown" || report.counts.unknown > 0);
  const filter = <Value extends string>(key: string, all: string, options: readonly Value[], optionLabel: (value: Value) => string) =>
    h("label", null, label(key), h("select", { "data-filter": key },
      h("option", { value: "" }, label(all)), ...options.map((value) => h("option", { value }, optionLabel(value))),
    ));

  return h("section", { class: "migration-report-page", "aria-label": label("title") },
    snapshot === undefined ? null : h("p", { class: "migration-report-review" }, label("snapshot"), " ", h("time", { datetime: snapshot, dir: "ltr" }, snapshot)),
    h("dl", { class: "migration-report-counts", "aria-label": label("inventory") }, ...statuses.map((status) => h("div", { "data-count": status },
      h("dt", null, label(status)), h("dd", null, formatNumber(lang, report.counts[status])),
    ))),
    h("div", { class: "migration-report-filters", hidden: true },
      filter("source", "all_sources", SOURCES, (source) => sourceNames[source]),
      filter("status", "all_statuses", statuses, label),
    ),
    h("h2", null, label("entries")),
    h("p", { class: "migration-report-count", role: "status", lang, "data-empty": label("empty"),
      "data-result-template": patternOf(lang, "migration_report_result_count") },
      t(lang, "migration_report_result_count", { count: formatNumber(lang, report.entries.length) }),
    ),
    h("ul", { class: "migration-report-list", role: "list" }, ...report.entries.map((entry) => entryView(entry, lang, baseOf(site), evidenceRoot))),
  );
};

export default migrationReportPage;
