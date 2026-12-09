import { readFileSync } from "node:fs";
import type {
  PublicReportProfileReport,
  PublicReportProfileStatus,
} from "./conformance.ts";
import { validate } from "./report-schema.ts";

export const QUALITY_REPORT_METRIC_IDS = ["a11y", "performance", "reader", "bidi"] as const;

export type QualityReportMetricId = (typeof QUALITY_REPORT_METRIC_IDS)[number];
export type QualityReportStatus = "pass" | "fail" | "unknown";
export type QualityReportSourceStatus = PublicReportProfileStatus | "missing";

export interface QualityReportMetricSource {
  readonly id: QualityReportMetricId;
  readonly check: string;
  readonly label: string;
  readonly report: string;
  readonly method: string;
}

export interface QualityReportEmbedInput {
  readonly report: PublicReportProfileReport;
  readonly run: string;
  readonly metrics: readonly QualityReportMetricSource[];
  readonly links: {
    readonly json: string;
    readonly svg: string;
  };
}

export interface QualityReportMetric {
  readonly id: QualityReportMetricId;
  readonly check: string;
  readonly label: string;
  readonly status: QualityReportStatus;
  readonly sourceStatus: QualityReportSourceStatus;
  readonly message: string;
  readonly report: string;
  readonly method: string;
}

export interface QualityReportEmbed {
  readonly artifactVersion: 1;
  readonly profile: "quality-report-embeds/v1";
  readonly title: string;
  readonly status: QualityReportStatus;
  readonly summary: {
    readonly pass: number;
    readonly fail: number;
    readonly unknown: number;
    readonly total: 4;
  };
  readonly source: {
    readonly run: string;
    readonly scope?: string;
    readonly revision?: string;
    readonly date?: string;
  };
  readonly links: {
    readonly json: string;
    readonly svg: string;
  };
  readonly metrics: readonly QualityReportMetric[];
}

function text(value: unknown, name: string): string {
  if (typeof value !== "string" || value.trim() === "") throw new Error(`quality report embeds need a non-empty ${name}`);
  return value.trim();
}

function publicUrl(value: unknown, name: string): string {
  const href = text(value, name);
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    throw new Error(`quality report embeds need a valid ${name} URL`);
  }
  if (url.protocol !== "https:" || url.username !== "" || url.password !== "") {
    throw new Error(`quality report embeds ${name} must be HTTPS without credentials`);
  }
  return url.toString();
}

function displayStatus(status: QualityReportSourceStatus): QualityReportStatus {
  return status === "pass" || status === "fail" ? status : "unknown";
}

/** Builds the one shareable view model consumed by the HTML, SVG and JSON renderers. */
export function createQualityReportEmbed(input: QualityReportEmbedInput): QualityReportEmbed {
  if (input.report?.reportVersion !== 1 || input.report.profile !== "public-report-profile/v1" || !Array.isArray(input.report.runs)) {
    throw new Error("quality report embeds need a public-report-profile/v1 report");
  }
  const runId = text(input.run, "run");
  if (!Array.isArray(input.metrics) || input.metrics.length !== QUALITY_REPORT_METRIC_IDS.length) {
    throw new Error("quality report embeds need exactly four metric sources");
  }
  const sources = QUALITY_REPORT_METRIC_IDS.map((id) => {
    const source = input.metrics.find((metric) => metric.id === id);
    if (source === undefined) throw new Error(`quality report embeds need the ${id} metric source`);
    return source;
  });
  if (new Set(input.metrics.map((metric) => metric.id)).size !== input.metrics.length) {
    throw new Error("quality report embeds metric IDs must be unique");
  }
  const checks = sources.map((source) => text(source.check, `${source.id} check`));
  if (new Set(checks).size !== checks.length) throw new Error("quality report embeds check IDs must be unique");
  const runs = input.report.runs as PublicReportProfileReport["runs"];
  const run = runs.find((candidate) => candidate.id === runId);
  const metrics = sources.map((source, index): QualityReportMetric => {
    const check = run?.checks.find((candidate) => candidate.id === checks[index]);
    const sourceStatus = check?.status ?? "missing";
    return {
      id: source.id,
      check: checks[index]!,
      label: text(source.label, `${source.id} label`),
      status: displayStatus(sourceStatus),
      sourceStatus,
      message: check?.message ?? (run === undefined ? "The selected report run is missing." : "The expected check is missing from the selected run."),
      report: publicUrl(source.report, `${source.id} report`),
      method: publicUrl(source.method, `${source.id} method`),
    };
  });
  const summary = {
    pass: metrics.filter((metric) => metric.status === "pass").length,
    fail: metrics.filter((metric) => metric.status === "fail").length,
    unknown: metrics.filter((metric) => metric.status === "unknown").length,
    total: 4 as const,
  };
  return {
    artifactVersion: 1,
    profile: "quality-report-embeds/v1",
    title: text(input.report.title, "report title"),
    status: summary.fail > 0 ? "fail" : summary.unknown > 0 ? "unknown" : "pass",
    summary,
    source: {
      run: runId,
      ...(run?.scope === undefined ? {} : { scope: run.scope }),
      ...(run?.revision === undefined ? {} : { revision: run.revision }),
      ...(run?.date === undefined ? {} : { date: run.date }),
    },
    links: {
      json: publicUrl(input.links?.json, "JSON"),
      svg: publicUrl(input.links?.svg, "SVG"),
    },
    metrics,
  };
}


/** Reads an untrusted artifact from site data without accepting a forged summary or unsafe link. */
export function parseQualityReportEmbed(value: unknown): QualityReportEmbed | undefined {
  const schema = JSON.parse(readFileSync(new URL("../schema/quality-report-embed.schema.json", import.meta.url), "utf8"));
  if (validate(schema, value).length > 0) return undefined;
  const artifact = value as QualityReportEmbed;
  if (new Set(artifact.metrics.map((metric) => metric.id)).size !== QUALITY_REPORT_METRIC_IDS.length) return undefined;
  if (QUALITY_REPORT_METRIC_IDS.some((id, index) => artifact.metrics[index]?.id !== id)) return undefined;
  if (new Set(artifact.metrics.map((metric) => metric.check)).size !== artifact.metrics.length) return undefined;
  try {
    publicUrl(artifact.links.json, "JSON");
    publicUrl(artifact.links.svg, "SVG");
    for (const metric of artifact.metrics) {
      if (displayStatus(metric.sourceStatus) !== metric.status) return undefined;
      publicUrl(metric.report, `${metric.id} report`);
      publicUrl(metric.method, `${metric.id} method`);
    }
  } catch {
    return undefined;
  }
  const summary = {
    pass: artifact.metrics.filter((metric) => metric.status === "pass").length,
    fail: artifact.metrics.filter((metric) => metric.status === "fail").length,
    unknown: artifact.metrics.filter((metric) => metric.status === "unknown").length,
    total: 4 as const,
  };
  if (JSON.stringify(summary) !== JSON.stringify(artifact.summary)) return undefined;
  const overall = summary.fail > 0 ? "fail" : summary.unknown > 0 ? "unknown" : "pass";
  return overall === artifact.status ? artifact : undefined;
}

/** Stable public JSON; no timestamp or environment-specific field is added. */
export function qualityReportEmbedJson(artifact: QualityReportEmbed): string {
  if (parseQualityReportEmbed(artifact) === undefined) throw new Error("invalid quality report embed artifact");
  return `${JSON.stringify(artifact, null, 2)}\n`;
}

export interface QualityReportSvgOptions {
  readonly format?: "card" | "badge";
}

type TokenValue = {
  readonly $value: string;
  readonly $extensions?: { readonly lateen?: { readonly dark?: string } };
};

type TokenFile = Readonly<Record<string, TokenValue>>;

function tokens(name: string): TokenFile {
  return JSON.parse(readFileSync(new URL(`../tokens/${name}.json`, import.meta.url), "utf8")) as TokenFile;
}

function xml(value: unknown): string {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&apos;",
  })[character]!);
}

function shortened(value: string, maximum: number): string {
  const characters = [...value];
  return characters.length <= maximum ? value : `${characters.slice(0, maximum - 1).join("")}…`;
}

function svgStatus(status: QualityReportStatus): string {
  return status === "pass" ? "Pass" : status === "fail" ? "Fail" : "Unknown";
}

function svgSummary(artifact: QualityReportEmbed): string {
  if (artifact.status === "pass") return `${artifact.summary.pass} / ${artifact.summary.total} passing`;
  if (artifact.status === "fail") return `${artifact.summary.fail} failed`;
  return "Unknown";
}

/** Renders a standalone, accessible SVG from the same artifact as HTML and JSON. */
export function qualityReportEmbedSvg(artifact: QualityReportEmbed, options: QualityReportSvgOptions = {}): string {
  if (parseQualityReportEmbed(artifact) === undefined) throw new Error("invalid quality report embed artifact");
  const color = tokens("color");
  const status = tokens("status");
  const radius = JSON.parse(readFileSync(new URL("../tokens/radius.json", import.meta.url), "utf8")) as Readonly<Record<string, string>>;
  const cardRadius = Number.parseFloat(radius.card ?? "0.625rem") * 16;
  const font = "Manrope, Vazirmatn, system-ui, sans-serif";
  const token = (file: TokenFile, name: string): TokenValue => {
    const value = file[name];
    if (value === undefined) throw new Error(`quality report embeds cannot find the ${name} token`);
    return value;
  };
  const colors = Object.fromEntries(["surface-card", "text", "heading", "muted", "border", "link"].map((name) => {
    const value = token(color, name);
    return [name, { light: value.$value, dark: value.$extensions?.lateen?.dark ?? value.$value }];
  })) as Record<string, { light: string; dark: string }>;
  const tones = Object.fromEntries(["positive", "negative", "neutral"].map((tone) => {
    const foreground = token(status, `${tone}-fg`);
    const background = token(status, `${tone}-bg`);
    const border = token(status, `${tone}-border`);
    return [tone, {
      light: { fg: foreground.$value, bg: background.$value, border: border.$value },
      dark: {
        fg: foreground.$extensions?.lateen?.dark ?? foreground.$value,
        bg: background.$extensions?.lateen?.dark ?? background.$value,
        border: border.$extensions?.lateen?.dark ?? border.$value,
      },
    }];
  })) as Record<string, { light: Record<string, string>; dark: Record<string, string> }>;
  const scheme = (mode: "light" | "dark"): string => [
    `.surface{fill:${colors["surface-card"]![mode]};stroke:${colors.border![mode]}}`,
    `.text{fill:${colors.text![mode]}}`,
    `.heading{fill:${colors.heading![mode]}}`,
    `.muted{fill:${colors.muted![mode]}}`,
    `.rule{stroke:${colors.border![mode]}}`,
    `.link{fill:${colors.link![mode]}}`,
    ...Object.entries(tones).map(([name, value]) => `.${name}{fill:${value[mode].bg};stroke:${value[mode].border}} .${name}-text{fill:${value[mode].fg}}`),
  ].join("\n");
  const style = `<style>${scheme("light")}\n@media (prefers-color-scheme: dark){${scheme("dark")}}</style>`;
  const title = xml(artifact.title);
  const description = xml(`${svgSummary(artifact)}. Each metric links to its raw report and measurement method.`);
  const root = (width: number, height: number, body: string): string => `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="quality-report-title quality-report-description">\n<title id="quality-report-title">${title}</title>\n<desc id="quality-report-description">${description}</desc>\n${style}\n${body}\n</svg>\n`;

  if (options.format === "badge") {
    const tone = artifact.status === "pass" ? "positive" : artifact.status === "fail" ? "negative" : "neutral";
    return root(320, 64, `<a href="${xml(artifact.links.json)}"><rect class="${tone}" x="1" y="1" width="318" height="62" rx="31" stroke-width="2"/><text class="${tone}-text" x="24" y="39" font-family="${font}" font-size="15"><tspan font-weight="600">Quality</tspan><tspan dx="12">${xml(svgSummary(artifact))}</tspan></text></a>`);
  }

  const width = 800;
  const rowHeight = 58;
  const height = 112 + artifact.metrics.length * rowHeight;
  const rows = artifact.metrics.map((metric, index) => {
    const y = 100 + index * rowHeight;
    const tone = metric.status === "pass" ? "positive" : metric.status === "fail" ? "negative" : "neutral";
    const statusText = metric.sourceStatus === "missing" || metric.sourceStatus === "stale" ? `${svgStatus(metric.status)} · ${metric.sourceStatus}` : svgStatus(metric.status);
    return `<g><line class="rule" x1="24" y1="${y}" x2="776" y2="${y}" stroke-width="1"/><text class="heading" x="32" y="${y + 35}" font-family="${font}" font-size="15" font-weight="600" dir="auto">${xml(shortened(metric.label, 28))}<title>${xml(metric.label)}</title></text><rect class="${tone}" x="250" y="${y + 15}" width="130" height="30" rx="15" stroke-width="1"/><text class="${tone}-text" x="315" y="${y + 35}" text-anchor="middle" font-family="${font}" font-size="12">${xml(statusText)}</text><a href="${xml(metric.report)}"><text class="link" x="408" y="${y + 35}" font-family="${font}" font-size="13">Raw report</text></a><a href="${xml(metric.method)}"><text class="link" x="520" y="${y + 35}" font-family="${font}" font-size="13">Measurement method</text></a></g>`;
  }).join("\n");
  return root(width, height, `<rect class="surface" x="1" y="1" width="798" height="${height - 2}" rx="${cardRadius}" stroke-width="2"/><text class="heading" x="32" y="45" font-family="${font}" font-size="22" font-weight="700" dir="auto">${xml(shortened(artifact.title, 54))}</text><text class="muted" x="32" y="73" font-family="${font}" font-size="14">${xml(svgSummary(artifact))}</text>${rows}`);
}
