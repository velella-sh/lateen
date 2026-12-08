import type { ReadinessStatus } from "@velella/mizzen/contracts";
import type { Browser } from "playwright";
import {
  bidiProfileMarkdown,
  readerProfileMarkdown,
  runBidiProfile,
  runReaderProfile,
  type BidiProfileInput,
  type BidiProfileReport,
  type ReaderProfileInput,
  type ReaderProfileReport,
} from "./conformance.ts";
import {
  launchChromium,
  visualCheck,
  visualRegressionMarkdown,
  type VisualCheckOptions,
  type VisualRegressionReport,
} from "../visual/index.ts";

export type ConformanceStatus = ReadinessStatus | "not-run";

export interface ConformanceRule {
  readonly id: string;
  readonly title: string;
  readonly method: string;
}

export const CONFORMANCE_EXPORT_RULES: readonly ConformanceRule[] = [
  { id: "CE-001", title: "Existing public inputs", method: "Reuse the three public suite option contracts." },
  { id: "CE-010", title: "Complete execution", method: "Run all suites or record all as not-run when no browser is available." },
  { id: "CE-020", title: "Aggregate status and counts", method: "Apply fail, unknown, not-run and pass precedence to suite counts." },
  { id: "CE-030", title: "Safe equivalent reports", method: "Render the aggregate and embedded reports as escaped plain Markdown." },
  { id: "CE-040", title: "Zero page assets", method: "Keep the runner in the Node-only public export." },
];

export interface ConformanceInput {
  readonly reader: ReaderProfileInput;
  readonly bidi: BidiProfileInput;
  readonly visual: VisualCheckOptions;
}

export interface ConformanceOptions {
  /** An existing Chromium browser shared by all suites. Null records every suite as not-run. */
  readonly browser?: Browser | null | undefined;
}

interface ConformanceSuite<Profile extends string, Report> {
  readonly profile: Profile;
  readonly status: ConformanceStatus;
  readonly report?: Report;
}

export type ConformanceSuiteReport =
  | ConformanceSuite<"reader-profile/v1", ReaderProfileReport>
  | ConformanceSuite<"bidi-profile/v1", BidiProfileReport>
  | ConformanceSuite<"visual-regression-contract/v1", VisualRegressionReport>;

export interface ConformanceReport {
  readonly reportVersion: 1;
  readonly profile: "conformance-export/v1";
  readonly tool: "@velella/lateen/conformance";
  readonly status: ConformanceStatus;
  readonly summary: Readonly<Record<ConformanceStatus, number>>;
  readonly rules: readonly ConformanceRule[];
  readonly suites: readonly ConformanceSuiteReport[];
}

export interface ConformanceResult {
  readonly report: ConformanceReport;
  readonly markdown: string;
}

const STATUSES = ["pass", "fail", "unknown", "not-run"] as const;

function aggregateReport(suites: readonly ConformanceSuiteReport[]): ConformanceReport {
  const status: ConformanceStatus = suites.some((suite) => suite.status === "fail")
    ? "fail"
    : suites.some((suite) => suite.status === "unknown")
      ? "unknown"
      : suites.some((suite) => suite.status === "not-run") ? "not-run" : "pass";
  return {
    reportVersion: 1,
    profile: "conformance-export/v1",
    tool: "@velella/lateen/conformance",
    status,
    summary: Object.fromEntries(STATUSES.map((item) => [item, suites.filter((suite) => suite.status === item).length])) as Record<ConformanceStatus, number>,
    rules: CONFORMANCE_EXPORT_RULES,
    suites,
  };
}

function result(report: ConformanceReport): ConformanceResult {
  return { report, markdown: conformanceMarkdown(report) };
}

async function notRun(input: ConformanceInput): Promise<ConformanceResult> {
  await runReaderProfile(input.reader, { browser: null });
  await runBidiProfile(input.bidi, { browser: null });
  return result(aggregateReport([
    { profile: "reader-profile/v1", status: "not-run" },
    { profile: "bidi-profile/v1", status: "not-run" },
    { profile: "visual-regression-contract/v1", status: "not-run" },
  ]));
}

/** Runs all three public conformance suites without importing their internals in the consuming project. */
export async function runConformance(input: ConformanceInput, options: ConformanceOptions = {}): Promise<ConformanceResult> {
  let browser = options.browser;
  let owned: Browser | undefined;
  if (browser === null) return notRun(input);
  if (browser === undefined) {
    try {
      owned = await launchChromium();
      browser = owned;
    } catch {
      return notRun(input);
    }
  }
  try {
    const reader = await runReaderProfile(input.reader, { browser });
    const bidi = await runBidiProfile(input.bidi, { browser });
    const visual = await visualCheck(input.visual, { browser });
    return result(aggregateReport([
      { profile: "reader-profile/v1", status: reader.status, report: reader },
      { profile: "bidi-profile/v1", status: bidi.status, report: bidi },
      { profile: "visual-regression-contract/v1", status: visual.report.status, report: visual.report },
    ]));
  } finally {
    await owned?.close();
  }
}

/** Renders the aggregate and every executed public suite report as escaped plain Markdown. */
export function conformanceMarkdown(report: ConformanceReport): string {
  if (report.reportVersion !== 1 || report.profile !== "conformance-export/v1" || report.tool !== "@velella/lateen/conformance") {
    throw new Error("unsupported conformance export report contract");
  }
  const lines = [
    "# Conformance export conformance-export/v1",
    "",
    `Status: **${report.status}** — ${STATUSES.map((status) => `${report.summary[status]} ${status}`).join(", ")}.`,
    "",
    "| Suite | Status |",
    "| --- | --- |",
  ];
  for (const suite of report.suites) {
    lines.push(`| ${suite.profile} | ${suite.status} |`);
    if (suite.report === undefined) continue;
    const rendered = suite.profile === "reader-profile/v1"
      ? readerProfileMarkdown(suite.report)
      : suite.profile === "bidi-profile/v1"
        ? bidiProfileMarkdown(suite.report)
        : visualRegressionMarkdown(suite.report);
    lines.push("", rendered.trimEnd());
  }
  return `${lines.join("\n")}\n`;
}
