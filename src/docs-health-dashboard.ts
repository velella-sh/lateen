import { readFileSync } from "node:fs";
import type { ReportRun } from "@velella/mizzen/contracts";
import type { PublicReportProfileCheck, PublicReportProfileStatus } from "./conformance.ts";
import { validate } from "./report-schema.ts";
import { safeHref } from "./url.ts";

/** Run IDs and minimum expected checks in the official ReportSet. Extra checks remain visible. */
export const DOCS_HEALTH_GROUPS = {
  quality: ["a11y", "performance", "reader", "bidi"],
  tests: ["unit", "smoke", "installed-package", "line-coverage"],
  budgets: ["javascript", "css"],
  conformance: ["reader", "bidi", "visual"],
  deferred: ["deferred-review"],
} as const;
export type DocsHealthGroup = keyof typeof DOCS_HEALTH_GROUPS;
export const DOCS_HEALTH_STATUSES = ["pass", "fail", "unknown", "not-run", "stale", "not-applicable"] as const;
export type DocsHealthSummary = Readonly<Record<PublicReportProfileStatus, number>>;

export interface DocsHealthCard {
  readonly id: DocsHealthGroup;
  readonly status: PublicReportProfileStatus;
  readonly revision?: string;
  readonly checks: readonly PublicReportProfileCheck[];
  readonly metrics: ReportRun["metrics"];
  readonly evidence: readonly string[];
}

export interface DocsHealthDashboard {
  readonly artifactVersion: 1;
  readonly profile: "docs-health-dashboard/v1";
  readonly scope: string;
  readonly revision: string;
  readonly asOf?: string;
  readonly status: PublicReportProfileStatus;
  readonly summary: DocsHealthSummary;
  readonly source: string;
  readonly json: string;
  readonly cards: readonly DocsHealthCard[];
}

export function docsHealthStatus(checks: readonly { readonly status: PublicReportProfileStatus }[]): PublicReportProfileStatus {
  for (const status of ["fail", "stale", "unknown", "not-run"] as const) {
    if (checks.some((check) => check.status === status)) return status;
  }
  return checks.some((check) => check.status === "pass") ? "pass" : "not-applicable";
}

export function docsHealthSummary(cards: readonly DocsHealthCard[]): DocsHealthSummary {
  const checks = cards.flatMap((card) => card.checks);
  return Object.fromEntries(DOCS_HEALTH_STATUSES.map((status) => [status, checks.filter((check) => check.status === status).length])) as Record<PublicReportProfileStatus, number>;
}

export function httpsEvidence(value: string): boolean {
  if (safeHref(value, ["https:"]) === undefined || !value.startsWith("https://")) return false;
  try {
    const url = new URL(value);
    return url.username === "" && url.password === "";
  } catch {
    return false;
  }
}

/** Snapshot URLs have a revision path segment, so a later deployment cannot silently replace them. */
export function revisionLink(value: string, revision: string): boolean {
  return httpsEvidence(value) && new URL(value).pathname.split("/").includes(revision);
}

/** Read the published view model defensively before rendering it or serializing it again. */
export function parseDocsHealthDashboard(value: unknown): DocsHealthDashboard | undefined {
  const schema = JSON.parse(readFileSync(new URL("../schema/docs-health-dashboard.schema.json", import.meta.url), "utf8"));
  if (validate(schema, value).length > 0) return undefined;
  const artifact = value as DocsHealthDashboard;
  if (artifact.source === artifact.json || !revisionLink(artifact.source, artifact.revision) || !revisionLink(artifact.json, artifact.revision)) return undefined;
  const groups = Object.keys(DOCS_HEALTH_GROUPS);
  if (artifact.cards.length !== groups.length || artifact.cards.some((card, index) => card.id !== groups[index])) return undefined;
  for (const card of artifact.cards) {
    const ids = new Set(card.checks.map((check) => check.id));
    if (ids.size !== card.checks.length || DOCS_HEALTH_GROUPS[card.id].some((id) => !ids.has(id))) return undefined;
    if (card.status !== docsHealthStatus(card.checks)) return undefined;
    if (card.evidence[0] !== artifact.source || card.evidence.some((url) => !httpsEvidence(url))) return undefined;
    if (card.revision !== artifact.revision && (card.revision !== undefined || card.metrics.length > 0 || card.evidence.length > 1 || card.checks.some((check) => check.status === "pass" || check.status === "fail"))) return undefined;
    if (card.checks.some((check) => check.status === "pass") && card.evidence.length < 2) return undefined;
    if (new Set(card.metrics.map((metric) => metric.id)).size !== card.metrics.length || card.metrics.some((metric) => !Number.isFinite(metric.value) || (metric.limit !== undefined && !Number.isFinite(metric.limit)))) return undefined;
  }
  const summary = docsHealthSummary(artifact.cards);
  if (DOCS_HEALTH_STATUSES.some((status) => summary[status] !== artifact.summary[status])) return undefined;
  return artifact.status === docsHealthStatus(artifact.cards) ? artifact : undefined;
}

export function docsHealthDashboardJson(artifact: DocsHealthDashboard): string {
  if (parseDocsHealthDashboard(artifact) === undefined) throw new Error("invalid docs health dashboard artifact");
  return `${JSON.stringify(artifact, null, 2)}\n`;
}
