export const VISUAL_REGRESSION_RULES = [
  { id: "VRC-001", title: "Local built-site input", method: "Validate local paths and route requests by exact origin." },
  { id: "VRC-002", title: "Unique stable cases", method: "Compare normalized page-name and viewport filenames." },
  { id: "VRC-010", title: "Pinned deterministic capture", method: "Use fixed Chromium context settings and record browser and Playwright versions." },
  { id: "VRC-011", title: "Explicit scenario emulation", method: "Apply and record viewport, direction, scheme, media, forced colors and JavaScript." },
  { id: "VRC-012", title: "Local settled fonts", method: "Block remote requests, await document.fonts.ready and record loaded families." },
  { id: "VRC-013", title: "No-JavaScript baseline", method: "Create a browser context with page scripts disabled." },
  { id: "VRC-020", title: "Explicit baseline update", method: "Write baselines only for update and fail missing baselines." },
  { id: "VRC-021", title: "Existing visual comparison", method: "Use the existing YIQ threshold and changed-pixel share comparer." },
  { id: "VRC-030", title: "Visual evidence", method: "Name current, baseline and failure-review PNG artifacts with portable paths." },
  { id: "VRC-031", title: "Safe equivalent reports", method: "Validate the versioned JSON view model and escape plain Markdown." },
  { id: "VRC-040", title: "Zero page assets", method: "Keep the checker in the Node-only visual export." },
] as const;

export interface VisualRegressionEnvironment {
  readonly browser: "chromium";
  readonly browserVersion: string;
  readonly playwrightVersion: string;
}

export interface VisualRegressionViewport {
  readonly name: string;
  readonly width: number;
  readonly height: number;
}

export type VisualRegressionArtifactKind = "current" | "baseline" | "before" | "after" | "diff" | "side-by-side";

export interface VisualRegressionArtifact {
  readonly kind: VisualRegressionArtifactKind;
  readonly path: string;
}

export interface VisualRegressionCase {
  readonly name: string;
  readonly page: string;
  readonly path: string;
  readonly viewport: VisualRegressionViewport;
  readonly direction: "ltr" | "rtl";
  readonly scheme: "light" | "dark";
  readonly media: "screen" | "print";
  readonly forcedColors: boolean;
  readonly javaScript: boolean;
  readonly status: "pass" | "fail" | "missing" | "updated";
  readonly changedShare?: number;
  readonly message?: string;
  readonly fonts: readonly string[];
  readonly artifacts: readonly VisualRegressionArtifact[];
}

export interface VisualRegressionReport {
  readonly reportVersion: 1;
  readonly profile: "visual-regression-contract/v1";
  readonly tool: "@velella/lateen/visual";
  readonly status: "pass" | "fail";
  readonly update: boolean;
  readonly environment: VisualRegressionEnvironment;
  readonly summary: { readonly pass: number; readonly fail: number; readonly missing: number; readonly updated: number };
  readonly cases: readonly VisualRegressionCase[];
}

function markdownText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

export function visualRegressionMarkdown(report: VisualRegressionReport): string {
  if (report.reportVersion !== 1 || report.profile !== "visual-regression-contract/v1" || report.tool !== "@velella/lateen/visual") {
    throw new Error("unsupported visual regression report contract");
  }
  const lines = [
    "# Visual regression contract visual-regression-contract/v1",
    "",
    `Status: **${report.status}** — ${report.summary.pass} passed, ${report.summary.fail} failed, ${report.summary.missing} missing, ${report.summary.updated} updated.`,
    "",
    `Browser: Chromium ${markdownText(report.environment.browserVersion)}; Playwright ${markdownText(report.environment.playwrightVersion)}.`,
    "",
    "| Page | Case | Viewport | Direction | Scheme | Settings | Status | Changed | Evidence |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ];
  for (const entry of report.cases) {
    const settings = `${entry.media}; forced colors ${entry.forcedColors ? "on" : "off"}; JavaScript ${entry.javaScript ? "on" : "off"}; fonts ${entry.fonts.join(", ") || "none"}`;
    const evidence = entry.artifacts.map((artifact) => `${artifact.kind}: ${artifact.path}`).join("; ");
    const changed = entry.changedShare === undefined ? "—" : `${(entry.changedShare * 100).toFixed(3)}%`;
    const message = entry.message === undefined ? "" : ` — ${entry.message}`;
    lines.push(`| ${markdownText(`${entry.page} (${entry.path})`)} | ${markdownText(entry.name)} | ${entry.viewport.name} (${entry.viewport.width}×${entry.viewport.height}) | ${entry.direction} | ${entry.scheme} | ${markdownText(settings)} | ${entry.status}${markdownText(message)} | ${changed} | ${markdownText(evidence)} |`);
  }
  return `${lines.join("\n")}\n`;
}
