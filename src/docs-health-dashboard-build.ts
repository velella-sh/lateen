import type { ReportSet } from "@velella/mizzen/contracts";
import { runPublicReportProfile } from "./conformance.ts";
import type { PublicReportProfileInput } from "./conformance.ts";
import {
  DOCS_HEALTH_GROUPS, docsHealthStatus, docsHealthSummary, parseDocsHealthDashboard,
  type DocsHealthCard, type DocsHealthDashboard, type DocsHealthGroup,
} from "./docs-health-dashboard.ts";

export interface DocsHealthDashboardInput extends Pick<PublicReportProfileInput, "report" | "scope" | "asOf" | "maxAgeDays"> {
  readonly revision: string;
  /** HTTPS location of the unchanged official ReportSet, under the selected revision. */
  readonly source: string;
  readonly json: string;
  /** Explicit applicability declarations for each run, using the public profile's existing option. */
  readonly notApplicable?: Readonly<Partial<Record<DocsHealthGroup, readonly string[]>>>;
}

/** Normalize the official producer format using the existing public report profile. */
export async function createDocsHealthDashboard(input: DocsHealthDashboardInput): Promise<DocsHealthDashboard> {
  const options = {
    scope: input.scope, revision: input.revision,
    ...(input.asOf === undefined ? {} : { asOf: input.asOf }),
    ...(input.maxAgeDays === undefined ? {} : { maxAgeDays: input.maxAgeDays }),
  };
  // Validate the entire report, including duplicate runs and comparison references, before selecting cards.
  const validated = await runPublicReportProfile({ ...options, report: input.report, checks: ["a11y"] });
  const report = input.report as ReportSet;
  const groups = Object.keys(DOCS_HEALTH_GROUPS) as DocsHealthGroup[];
  if (report.runs.some((run) => !groups.includes(run.id as DocsHealthGroup))) throw new Error("unknown docs health report run ID");
  const cards = await Promise.all(groups.map(async (id): Promise<DocsHealthCard> => {
    const expected = DOCS_HEALTH_GROUPS[id];
    const run = report.runs.find((candidate) => candidate.id === id);
    if (run === undefined) {
      return { id, status: "not-run", checks: expected.map((check) => ({ id: check, status: "not-run", message: "The expected run was not reported." })), metrics: [], evidence: [input.source] };
    }
    const notApplicable = input.notApplicable?.[id];
    const normalized = await runPublicReportProfile({ ...options, report: { ...report, runs: [run], comparisons: [] }, checks: expected,
      ...(notApplicable === undefined ? {} : { notApplicable }),
    });
    const result = normalized.runs[0]!;
    // Applicability can override a stale check in the public profile, but it cannot make old evidence current.
    const freshness = validated.runs.find((candidate) => candidate.id === id)!;
    const current = run.scope === input.scope && run.revision === input.revision && freshness.status !== "stale";
    // The pinned ReportSet records missing/stale data, without linking an older run as current evidence.
    const evidence = current ? [input.source, ...result.evidence] : [input.source];
    return {
      id,
      status: result.status,
      ...(current ? { revision: input.revision } : {}),
      checks: result.checks,
      metrics: current && result.evidence.length > 0 ? run.metrics : [],
      evidence,
    };
  }));
  const artifact: DocsHealthDashboard = {
    artifactVersion: 1, profile: "docs-health-dashboard/v1", scope: input.scope, revision: input.revision,
    ...(input.asOf === undefined ? {} : { asOf: input.asOf }),
    status: docsHealthStatus(cards), summary: docsHealthSummary(cards), source: input.source, json: input.json, cards,
  };
  if (parseDocsHealthDashboard(artifact) === undefined) throw new Error("invalid docs health dashboard input or evidence links");
  return artifact;
}
