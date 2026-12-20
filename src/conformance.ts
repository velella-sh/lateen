/// <reference lib="dom" />
/// <reference types="node" />

import { readdir, readFile, realpath, stat } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { ReadinessStatus, ReportRun, ReportSet, ThemeOverridesConfig } from "@velella/mizzen/contracts";
import type { Browser, BrowserContext, Page } from "playwright";
import { isMap, parseDocument } from "yaml";
import { isRecord } from "./guards.ts";
import { validate as validateJsonSchema, type JsonSchema } from "./report-schema.ts";

export type OverrideContractStatus = ReadinessStatus;
export type OverrideContractKind = "component" | "layout";
export type OverrideContractDiagnostic =
  | "overrides.invalid-config"
  | "overrides.unknown-unit"
  | "overrides.outside-site"
  | "overrides.missing-file"
  | "overrides.invalid-export";

export interface OverrideContractRule {
  readonly id: string;
  readonly title: string;
  readonly method: string;
}

export const OVERRIDE_CONTRACT_RULES: readonly OverrideContractRule[] = [
  { id: "OC-001", title: "Valid override configuration", method: "Parse mizzen.yml and validate the public ThemeOverridesConfig shape." },
  { id: "OC-002", title: "Unique configured unit names", method: "Inspect YAML mapping keys before duplicate values can be discarded." },
  { id: "OC-010", title: "Existing theme unit", method: "Discover component and layout names at the theme registry's folder boundaries." },
  { id: "OC-020", title: "Site-contained module path", method: "Resolve the configured path lexically and through real paths before import." },
  { id: "OC-021", title: "Existing regular module file", method: "Inspect the contained path without importing it." },
  { id: "OC-022", title: "Function default export", method: "Import the contained module and inspect its default export." },
];

export interface OverrideContractInput {
  readonly siteRoot: string;
  readonly themeRoot: string;
}

export interface OverrideContractCheck {
  readonly rule: string;
  readonly status: OverrideContractStatus;
  readonly message: string;
  readonly kind?: OverrideContractKind;
  readonly name?: string;
  readonly path?: string;
  readonly diagnostic?: OverrideContractDiagnostic;
}

export interface OverrideContractReport {
  readonly reportVersion: 1;
  readonly profile: "override-contract/v1";
  readonly tool: "@velella/lateen/conformance";
  readonly theme: string;
  readonly status: OverrideContractStatus;
  readonly summary: { readonly pass: number; readonly fail: number; readonly unknown: number };
  readonly rules: readonly OverrideContractRule[];
  readonly checks: readonly OverrideContractCheck[];
}

type OverrideFolder = "components" | "layouts";
type OverrideEntry = { readonly folder: OverrideFolder; readonly kind: OverrideContractKind; readonly name: string; readonly path: string };

function yamlValue(map: unknown, key: string): unknown {
  if (!isMap(map)) return undefined;
  return map.items.find((pair) => String(pair.key) === key)?.value;
}

function duplicateOverrideKeys(contents: unknown): string[] {
  const overrides = yamlValue(yamlValue(contents, "theme"), "overrides");
  const duplicates: string[] = [];
  for (const folder of ["components", "layouts"] as const) {
    const mapping = yamlValue(overrides, folder);
    if (!isMap(mapping)) continue;
    const seen = new Set<string>();
    for (const pair of mapping.items) {
      const name = String(pair.key);
      if (seen.has(name)) duplicates.push(`theme.overrides.${folder}.${name}`);
      seen.add(name);
    }
  }
  return duplicates;
}

function overrideConfig(value: unknown): { overrides?: ThemeOverridesConfig; problems: string[] } {
  if (value === undefined) return { problems: [] };
  if (!isRecord(value)) return { problems: ["theme.overrides must be a mapping"] };
  const problems = Object.keys(value).filter((key) => key !== "components" && key !== "layouts")
    .map((key) => `theme.overrides.${key} is not a supported kind`);
  for (const folder of ["components", "layouts"] as const) {
    const mapping = value[folder];
    if (mapping === undefined) continue;
    if (!isRecord(mapping)) {
      problems.push(`theme.overrides.${folder} must be a mapping`);
      continue;
    }
    for (const [name, path] of Object.entries(mapping)) {
      if (name.length === 0 || name.includes("/")) problems.push(`theme.overrides.${folder}.${name} has an invalid unit name`);
      if (typeof path !== "string" || path.length === 0) problems.push(`theme.overrides.${folder}.${name} must name a non-empty path string`);
    }
  }
  return problems.length === 0 ? { overrides: value as ThemeOverridesConfig, problems } : { problems };
}

function overrideEntries(overrides: ThemeOverridesConfig | undefined): OverrideEntry[] {
  return (["components", "layouts"] as const).flatMap((folder) =>
    Object.entries(overrides?.[folder] ?? {}).map(([name, path]) => ({
      folder,
      kind: folder === "components" ? "component" as const : "layout" as const,
      name,
      path,
    })),
  );
}

async function allowedThemeUnits(themeRoot: string): Promise<Readonly<Record<OverrideFolder, Set<string>>>> {
  const layouts = (await readdir(resolve(themeRoot, "layouts"), { withFileTypes: true }))
    .filter((entry) => entry.isFile() && entry.name.endsWith(".ts") && entry.name.toLowerCase() !== "readme.ts")
    .map((entry) => entry.name.slice(0, -3));
  const components: string[] = [];
  for (const entry of await readdir(resolve(themeRoot, "components"), { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith(".") || entry.name.startsWith("_")) continue;
    try {
      if ((await stat(resolve(themeRoot, "components", entry.name, "index.ts"))).isFile()) components.push(entry.name);
    } catch {
      continue;
    }
  }
  return { components: new Set(components), layouts: new Set(layouts) };
}

function overrideResult(
  rule: string,
  status: OverrideContractStatus,
  message: string,
  entry?: OverrideEntry,
  diagnostic?: OverrideContractDiagnostic,
): OverrideContractCheck {
  return {
    rule,
    status,
    message,
    ...(entry === undefined ? {} : { kind: entry.kind, name: entry.name, path: entry.path }),
    ...(diagnostic === undefined ? {} : { diagnostic }),
  };
}

function overrideReport(theme: string, checks: readonly OverrideContractCheck[]): OverrideContractReport {
  return {
    reportVersion: 1,
    profile: "override-contract/v1",
    tool: "@velella/lateen/conformance",
    theme,
    status: overall(checks),
    summary: {
      pass: checks.filter((check) => check.status === "pass").length,
      fail: checks.filter((check) => check.status === "fail").length,
      unknown: checks.filter((check) => check.status === "unknown").length,
    },
    rules: OVERRIDE_CONTRACT_RULES,
    checks,
  };
}

/** Checks override-contract/v1 without building or modifying the site. */
export async function runOverrideContract(input: OverrideContractInput): Promise<OverrideContractReport> {
  if (typeof input.siteRoot !== "string" || input.siteRoot.trim() === "") throw new Error("override contract needs a non-empty siteRoot");
  if (typeof input.themeRoot !== "string" || input.themeRoot.trim() === "") throw new Error("override contract needs a non-empty themeRoot");
  const siteRoot = resolve(input.siteRoot);
  const themeRoot = resolve(input.themeRoot);
  let document: ReturnType<typeof parseDocument>;
  try {
    document = parseDocument(await readFile(resolve(siteRoot, "mizzen.yml"), "utf8"), { uniqueKeys: false });
  } catch {
    return overrideReport("lateen", [
      overrideResult("OC-001", "fail", "theme.overrides cannot be read because mizzen.yml is missing or unreadable.", undefined, "overrides.invalid-config"),
      overrideResult("OC-002", "unknown", "theme.overrides duplicate names were not measured because the config could not be read."),
    ]);
  }
  const config = isRecord(document.toJS()) ? document.toJS() as Record<string, unknown> : {};
  const theme = isRecord(config.theme) && typeof config.theme.name === "string" && config.theme.name !== "" ? config.theme.name : "lateen";
  const rawOverrides = isRecord(config.theme) ? config.theme.overrides : undefined;
  const parsed = overrideConfig(rawOverrides);
  const duplicates = duplicateOverrideKeys(document.contents);
  const checks: OverrideContractCheck[] = [
    overrideResult(
      "OC-001",
      document.errors.length === 0 && parsed.problems.length === 0 ? "pass" : "fail",
      document.errors.length === 0 && parsed.problems.length === 0
        ? "theme.overrides matches the public configuration contract."
        : `theme.overrides is invalid: ${[...document.errors.map((error) => error.name), ...parsed.problems].join("; ")}.`,
      undefined,
      document.errors.length === 0 && parsed.problems.length === 0 ? undefined : "overrides.invalid-config",
    ),
    overrideResult(
      "OC-002",
      parsed.overrides === undefined && rawOverrides !== undefined ? "unknown" : duplicates.length === 0 ? "pass" : "fail",
      duplicates.length === 0 ? "theme.overrides has no duplicate names in either kind." : `theme.overrides has duplicate names: ${duplicates.join(", ")}.`,
      undefined,
      duplicates.length === 0 ? undefined : "overrides.invalid-config",
    ),
  ];
  if (parsed.overrides === undefined) return overrideReport(theme, checks);

  const allowed = await allowedThemeUnits(themeRoot);
  for (const entry of overrideEntries(parsed.overrides)) {
    const setting = `theme.overrides.${entry.folder}.${entry.name}`;
    const known = allowed[entry.folder].has(entry.name);
    checks.push(overrideResult(
      "OC-010",
      known ? "pass" : "fail",
      known ? `${setting} names an existing ${entry.kind}.` : `${setting} names no ${entry.kind} "${entry.name}" in theme "${theme}".`,
      entry,
      known ? undefined : "overrides.unknown-unit",
    ));

    const absolute = resolve(siteRoot, entry.path);
    const rel = relative(siteRoot, absolute);
    const lexical = entry.path.trim() !== "" && !isAbsolute(entry.path) && rel !== "" && rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
    if (!lexical) {
      checks.push(
        overrideResult("OC-020", "fail", `${setting} must stay inside the site root, not "${entry.path}".`, entry, "overrides.outside-site"),
        overrideResult("OC-021", "unknown", `${setting} was not inspected because its path leaves the site.`, entry),
        overrideResult("OC-022", "unknown", `${setting} was not imported because its path leaves the site.`, entry),
      );
      continue;
    }

    let file: Awaited<ReturnType<typeof stat>> | undefined;
    try {
      file = await stat(absolute);
    } catch {
      file = undefined;
    }
    if (file === undefined) {
      checks.push(
        overrideResult("OC-020", "unknown", `${setting} could not complete real-path containment because "${entry.path}" does not exist.`, entry),
        overrideResult("OC-021", "fail", `${setting} names "${entry.path}", which does not exist.`, entry, "overrides.missing-file"),
        overrideResult("OC-022", "unknown", `${setting} was not imported because its module does not exist.`, entry),
      );
      continue;
    }

    const [rootReal, fileReal] = await Promise.all([realpath(siteRoot).catch(() => undefined), realpath(absolute).catch(() => undefined)]);
    const contained = rootReal !== undefined && fileReal !== undefined && (fileReal === rootReal || fileReal.startsWith(`${rootReal}${sep}`));
    if (!contained) {
      checks.push(
        overrideResult("OC-020", "fail", `${setting} resolves outside the site root through a symbolic link: "${entry.path}".`, entry, "overrides.outside-site"),
        overrideResult("OC-021", "unknown", `${setting} was not accepted because its real path leaves the site.`, entry),
        overrideResult("OC-022", "unknown", `${setting} was not imported because its real path leaves the site.`, entry),
      );
      continue;
    }

    checks.push(
      overrideResult("OC-020", "pass", `${setting} stays inside the site root.`, entry),
      overrideResult("OC-021", file.isFile() ? "pass" : "fail", file.isFile() ? `${setting} names a regular file.` : `${setting} names "${entry.path}", which is not a regular file.`, entry, file.isFile() ? undefined : "overrides.missing-file"),
    );
    if (!file.isFile()) {
      checks.push(overrideResult("OC-022", "unknown", `${setting} was not imported because it is not a regular file.`, entry));
      continue;
    }
    try {
      const module = await import(pathToFileURL(absolute).href) as { default?: unknown };
      const valid = typeof module.default === "function";
      checks.push(overrideResult(
        "OC-022",
        valid ? "pass" : "fail",
        valid ? `${setting} default-exports a ${entry.kind} function.` : `${setting} must default-export a ${entry.kind} function.`,
        entry,
        valid ? undefined : "overrides.invalid-export",
      ));
    } catch (error) {
      const name = error instanceof Error ? error.name : "Error";
      checks.push(overrideResult("OC-022", "fail", `${setting} could not load "${entry.path}" (${name}); fix its imports, syntax and default export.`, entry, "overrides.invalid-export"));
    }
  }
  return overrideReport(theme, checks);
}

/** Renders an override report as escaped plain Markdown. */
export function overrideContractMarkdown(report: OverrideContractReport): string {
  if (report.reportVersion !== 1 || report.profile !== "override-contract/v1" || report.tool !== "@velella/lateen/conformance") {
    throw new Error("unsupported override contract report contract");
  }
  const lines = [
    "# Override contract override-contract/v1",
    "",
    `Status: **${report.status}** — ${report.summary.pass} passed, ${report.summary.fail} failed, ${report.summary.unknown} unknown.`,
    "",
    "| Kind | Name | Rule | Status | Diagnostic | Message |",
    "| --- | --- | --- | --- | --- | --- |",
  ];
  for (const check of report.checks) {
    lines.push(`| ${check.kind ?? "site"} | ${markdownText(check.name ?? "theme.overrides")} | ${check.rule} | ${check.status} | ${check.diagnostic ?? "—"} | ${markdownText(check.message)} |`);
  }
  return `${lines.join("\n")}\n`;
}

export type ReaderProfileStatus = ReadinessStatus;

export interface ReaderProfileRule {
  readonly id: string;
  readonly title: string;
  readonly method: string;
}

export const READER_PROFILE_RULES: readonly ReaderProfileRule[] = [
  { id: "RP-001", title: "One visible main landmark", method: "Count visible main elements with JavaScript disabled." },
  { id: "RP-002", title: "Named navigation landmarks", method: "Inspect navigation accessible-name inputs when more than one nav is visible." },
  { id: "RP-010", title: "One primary heading", method: "Count visible h1 descendants of main." },
  { id: "RP-011", title: "Heading order without skipped levels", method: "Compare visible h1-h6 levels in document order." },
  { id: "RP-020", title: "Visible keyboard focus", method: "Tab through visible controls and inspect computed outline and box shadow." },
  { id: "RP-021", title: "Skip navigation to main", method: "Resolve the first visible focusable element's fragment target." },
  { id: "RP-030", title: "Reflow at 400 percent", method: "Compare root scrollWidth and clientWidth at 320 CSS pixels." },
  { id: "RP-040", title: "Readable print content", method: "Inspect main, navigation and page widths in print emulation." },
  { id: "RP-050", title: "Readable content without JavaScript", method: "Inspect the main landmark's visible text with JavaScript disabled." },
  { id: "RP-051", title: "Navigation without JavaScript", method: "Resolve visible navigation links to non-fragment HTTP(S) destinations." },
  { id: "RP-060", title: "Declared page language", method: "Inspect the root lang primary subtag." },
  { id: "RP-061", title: "Readable body typography and measure", method: "Inspect visible paragraph font size, line height and ch measure." },
  { id: "RP-062", title: "Declared and computed text direction", method: "Compare root dir with the main landmark's computed direction." },
  { id: "RP-070", title: "Focus in forced colors", method: "Repeat keyboard focus measurement with forced-colors active." },
  { id: "RP-071", title: "Reduced motion", method: "Inspect computed animations and transitions in reduced-motion emulation." },
];

export interface ReaderProfilePageInput {
  readonly name: string;
  readonly html?: string;
  readonly url?: string;
}

export interface ReaderProfileInput {
  readonly pages: readonly ReaderProfilePageInput[];
}

export interface ReaderProfileOptions {
  /** An existing Chromium browser. Null reports every check as unknown instead of launching one. */
  readonly browser?: Browser | null | undefined;
}

export interface ReaderProfileCheck {
  readonly rule: string;
  readonly status: ReaderProfileStatus;
  readonly message: string;
}

export interface ReaderProfilePageReport {
  readonly name: string;
  readonly status: ReaderProfileStatus;
  readonly checks: readonly ReaderProfileCheck[];
}

export interface ReaderProfileReport {
  readonly reportVersion: 1;
  readonly profile: "reader-profile/v1";
  readonly tool: "@velella/lateen/conformance";
  readonly status: ReaderProfileStatus;
  readonly summary: { readonly pass: number; readonly fail: number; readonly unknown: number };
  readonly pages: readonly ReaderProfilePageReport[];
  readonly rules: readonly ReaderProfileRule[];
}

const FOCUSABLE = "a[href]:not([tabindex^='-']), button:not([disabled]):not([tabindex^='-']), input:not([disabled]):not([type=hidden]):not([tabindex^='-']), select:not([disabled]):not([tabindex^='-']), textarea:not([disabled]):not([tabindex^='-']), [tabindex]:not([tabindex^='-'])";
const RAW_URL = "http://reader-profile.invalid/";
const NO_BROWSER = "No browser is available; install the optional Playwright peer and Chromium, or pass a browser. This check was not run.";

function overall(checks: readonly ReaderProfileCheck[]): ReaderProfileStatus {
  if (checks.some((check) => check.status === "fail")) return "fail";
  if (checks.some((check) => check.status === "unknown")) return "unknown";
  return "pass";
}

function pageReport(name: string, measured: Readonly<Record<string, ReaderProfileCheck>>): ReaderProfilePageReport {
  const checks = READER_PROFILE_RULES.map(
    (rule): ReaderProfileCheck => measured[rule.id] ?? { rule: rule.id, status: "unknown", message: "This check did not run." },
  );
  return { name, status: overall(checks), checks };
}

function unknownPage(name: string, message: string): ReaderProfilePageReport {
  return pageReport(name, Object.fromEntries(READER_PROFILE_RULES.map((rule) => [rule.id, { rule: rule.id, status: "unknown", message }])));
}

function validateInput(input: ReaderProfileInput, profile = "reader profile"): void {
  if (!Array.isArray(input.pages) || input.pages.length === 0) throw new Error(`${profile} needs at least one page`);
  const names = new Set<string>();
  for (const page of input.pages) {
    if (typeof page.name !== "string" || page.name.trim() === "") throw new Error(`${profile} needs a non-empty page name`);
    if (names.has(page.name)) throw new Error(`${profile} needs unique page names`);
    names.add(page.name);
    const hasHtml = typeof page.html === "string";
    const hasUrl = typeof page.url === "string";
    if (hasHtml === hasUrl) throw new Error(`page ${page.name} needs exactly one of html or url`);
    if (!hasUrl) continue;
    let url: URL;
    try {
      url = new URL(page.url as string);
    } catch {
      throw new Error(`page ${page.name} needs an http(s) URL`);
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error(`page ${page.name} needs an http(s) URL`);
    if (url.username !== "" || url.password !== "") throw new Error(`page ${page.name} URL must not contain credentials`);
  }
}

interface Opened {
  readonly context: BrowserContext;
  readonly page: Page;
}

async function openPage(
  browser: Browser,
  input: ReaderProfilePageInput,
  options: { readonly javaScriptEnabled: boolean; readonly forcedColors?: "active" | "none"; readonly reducedMotion?: "reduce" | "no-preference" },
): Promise<Opened> {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    javaScriptEnabled: options.javaScriptEnabled,
    forcedColors: options.forcedColors ?? null,
    reducedMotion: options.reducedMotion ?? null,
  });
  const raw = input.html !== undefined;
  const target = raw ? RAW_URL : (input.url as string);
  const origin = new URL(target).origin;
  await context.route("**/*", async (route) => {
    const request = route.request();
    if (raw && request.resourceType() === "document" && request.url() === RAW_URL) {
      return route.fulfill({ status: 200, contentType: "text/html", body: input.html });
    }
    if (!raw && new URL(request.url()).origin === origin) return route.continue();
    return route.abort();
  });
  try {
    const page = await context.newPage();
    const response = await page.goto(target, { waitUntil: "load", timeout: 10_000 });
    if (response === null || !response.ok()) throw new Error("page did not load");
    return { context, page };
  } catch (error) {
    await context.close();
    throw error;
  }
}

function baselineChecks(focusable: string): Record<string, ReaderProfileCheck> {
  const visible = (element: Element): boolean => {
    const style = getComputedStyle(element);
    return style.display !== "none" && style.visibility !== "hidden" && element.getBoundingClientRect().width > 0 && element.getBoundingClientRect().height > 0;
  };
  const check = (rule: string, ok: boolean, pass: string, fail: string): ReaderProfileCheck => ({ rule, status: ok ? "pass" : "fail", message: ok ? pass : fail });
  const mains = [...document.querySelectorAll("main")].filter(visible);
  const main = mains[0];
  const navs = [...document.querySelectorAll("nav")].filter(visible);
  const named = (nav: Element): boolean => {
    if ((nav.getAttribute("aria-label") ?? "").trim() !== "") return true;
    const ids = (nav.getAttribute("aria-labelledby") ?? "").trim().split(/\s+/).filter(Boolean);
    return ids.length > 0 && ids.every((id) => (document.getElementById(id)?.textContent ?? "").trim() !== "");
  };
  const headings = main === undefined ? [] : [...main.querySelectorAll("h1, h2, h3, h4, h5, h6")].filter(visible);
  const levels = headings.map((heading) => Number(heading.tagName.slice(1)));
  const headingOrder = levels.every((level, index) => index === 0 || level <= (levels[index - 1] as number) + 1);
  const primary = main === undefined ? 0 : [...main.querySelectorAll("h1")].filter(visible).length;
  const first = [...document.querySelectorAll(focusable)].filter(visible)[0];
  const href = first?.getAttribute("href") ?? "";
  const skips = first?.tagName === "A" && href.startsWith("#") && href.length > 1 && document.getElementById(href.slice(1)) === main;
  const text = (main?.innerText ?? "").replace(/\s+/g, " ").trim();
  const navigation = navs.flatMap((nav) => [...nav.querySelectorAll("a[href]")].filter(visible)).some((link) => {
    const value = link.getAttribute("href") ?? "";
    if (value.trim() === "" || value.startsWith("#")) return false;
    try {
      const url = new URL(value, document.baseURI);
      return url.protocol === "http:" || url.protocol === "https:";
    } catch {
      return false;
    }
  });
  const lang = document.documentElement.lang.trim();
  const paragraphs = main === undefined ? [] : [...main.querySelectorAll("p")].filter(visible);
  const paragraphMetrics = paragraphs.map((paragraph) => {
    const style = getComputedStyle(paragraph);
    const fontSize = Number.parseFloat(style.fontSize);
    const lineHeight = Number.parseFloat(style.lineHeight);
    const canvas = document.createElement("canvas").getContext("2d");
    if (canvas !== null) canvas.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const ch = canvas?.measureText("0").width ?? 0;
    return { fontSize, ratio: lineHeight / fontSize, measure: ch > 0 ? paragraph.getBoundingClientRect().width / ch : Number.POSITIVE_INFINITY };
  });
  const typography = paragraphs.length > 0 && paragraphMetrics.every((metric) => metric.fontSize >= 16 && metric.ratio >= 1.4 && metric.measure <= 80);
  const direction = (document.documentElement.getAttribute("dir") ?? "").trim().toLowerCase();
  const computedDirection = main === undefined ? "" : getComputedStyle(main).direction;

  return Object.fromEntries([
    check("RP-001", mains.length === 1, "One visible main landmark is present.", `Found ${mains.length} visible main landmarks; expected exactly one.`),
    check("RP-002", navs.length <= 1 || navs.every(named), "Visible navigation landmarks are named.", "Multiple navigation landmarks are present and at least one has no accessible name."),
    check("RP-010", primary === 1, "Main has one visible h1.", `Main has ${primary} visible h1 headings; expected exactly one.`),
    check("RP-011", headingOrder, "Heading levels do not skip.", `Heading levels skip in document order: ${levels.join(", ") || "none"}.`),
    check("RP-021", skips, "The first focusable element skips to main.", "The first focusable element is not a fragment link to the main landmark."),
    check("RP-050", main !== undefined && visible(main) && text !== "", "Main text is readable with JavaScript disabled.", "Main has no visible text with JavaScript disabled."),
    check("RP-051", navigation, "A real navigation link works without JavaScript.", "No visible navigation link has a non-fragment HTTP(S) destination."),
    check("RP-060", /^[a-zA-Z]{2,3}(?:-|$)/.test(lang), `The page language is ${lang}.`, "The root element has no valid-looking language primary subtag."),
    check("RP-061", typography, "Body paragraphs meet the font, leading and measure limits.", "A main paragraph is missing or has less than 16px text, less than 1.4 leading, or more than 80ch measure."),
    check("RP-062", (direction === "ltr" || direction === "rtl") && computedDirection === direction, `Text direction is ${direction}.`, "Root dir is absent or differs from the main landmark's computed direction."),
  ].map((result) => [result.rule, result]));
}

async function measureFocus(page: Page, rule: string): Promise<ReaderProfileCheck> {
  const count = await page.evaluate((selector) => {
    return [...document.querySelectorAll(selector)].filter((element) => {
      const style = getComputedStyle(element);
      const box = element.getBoundingClientRect();
      return style.display !== "none" && style.visibility !== "hidden" && box.width > 0 && box.height > 0;
    }).length;
  }, FOCUSABLE);
  if (count === 0) return { rule, status: "fail", message: "The page has no visible keyboard-focusable controls." };
  for (let index = 0; index < count; index++) {
    await page.keyboard.press("Tab");
    const current = await page.evaluate(() => {
      const element = document.activeElement;
      if (element === null || element === document.body || element === document.documentElement) return { name: "no control", visible: false };
      const style = getComputedStyle(element);
      const outline = style.outlineStyle !== "none" && Number.parseFloat(style.outlineWidth) > 0;
      return { name: element.tagName.toLowerCase(), visible: outline || style.boxShadow !== "none" };
    });
    if (!current.visible) return { rule, status: "fail", message: `${current.name} has no visible outline or box shadow at Tab stop ${index + 1}.` };
  }
  return { rule, status: "pass", message: `All ${count} visible controls show keyboard focus.` };
}

function reducedMotionCheck(): ReaderProfileCheck {
  const seconds = (values: string): number => Math.max(0, ...values.split(",").map((value) => {
    const trimmed = value.trim();
    return trimmed.endsWith("ms") ? Number.parseFloat(trimmed) / 1000 : Number.parseFloat(trimmed) || 0;
  }));
  const visible = (element: Element): boolean => {
    const style = getComputedStyle(element);
    const box = element.getBoundingClientRect();
    return style.display !== "none" && style.visibility !== "hidden" && box.width > 0 && box.height > 0;
  };
  for (const element of [...document.querySelectorAll("body *")].filter(visible)) {
    for (const pseudo of [null, "::before", "::after"] as const) {
      const style = getComputedStyle(element, pseudo);
      const animates = style.animationName !== "none" && style.animationPlayState === "running" && seconds(style.animationDuration) > 0.00001;
      const transitions = style.transitionProperty !== "none" && seconds(style.transitionDuration) > 0.00001;
      if (animates || transitions) {
        return { rule: "RP-071", status: "fail", message: `${element.tagName.toLowerCase()}${pseudo ?? ""} still ${animates ? "animates" : "transitions"} in reduced-motion mode.` };
      }
    }
  }
  return { rule: "RP-071", status: "pass", message: "No visible element animates or transitions in reduced-motion mode." };
}

async function measurePage(browser: Browser, input: ReaderProfilePageInput): Promise<ReaderProfilePageReport> {
  const measured: Record<string, ReaderProfileCheck> = {};
  const baseline = await openPage(browser, input, { javaScriptEnabled: false });
  try {
    Object.assign(measured, await baseline.page.evaluate(baselineChecks, FOCUSABLE));
    await baseline.page.setViewportSize({ width: 320, height: 900 });
    measured["RP-030"] = await baseline.page.evaluate(() => {
      const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
      return { rule: "RP-030", status: overflow <= 1 ? "pass" : "fail", message: overflow <= 1 ? "The page reflows at 320 CSS pixels." : `The page overflows horizontally by ${overflow} CSS pixels.` };
    });
    await baseline.page.emulateMedia({ media: "print" });
    measured["RP-040"] = await baseline.page.evaluate(() => {
      const visible = (element: Element): boolean => {
        const style = getComputedStyle(element);
        const box = element.getBoundingClientRect();
        return style.display !== "none" && style.visibility !== "hidden" && box.width > 0 && box.height > 0;
      };
      const main = document.querySelector("main");
      const navsVisible = [...document.querySelectorAll("nav")].some(visible);
      const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
      const ok = main !== null && visible(main) && !navsVisible && overflow <= 1;
      return { rule: "RP-040", status: ok ? "pass" : "fail", message: ok ? "Print keeps main content, removes navigation and avoids overflow." : "Print must keep main visible, hide navigation and avoid horizontal overflow." };
    });
  } finally {
    await baseline.context.close();
  }

  for (const [rule, forcedColors] of [["RP-020", "none"], ["RP-070", "active"]] as const) {
    const opened = await openPage(browser, input, { javaScriptEnabled: true, forcedColors });
    try {
      measured[rule] = await measureFocus(opened.page, rule);
    } finally {
      await opened.context.close();
    }
  }

  const reduced = await openPage(browser, input, { javaScriptEnabled: true, reducedMotion: "reduce" });
  try {
    measured["RP-071"] = await reduced.page.evaluate(reducedMotionCheck);
  } finally {
    await reduced.context.close();
  }
  return pageReport(input.name, measured);
}

/** Measures reader-profile/v1 against independent HTML pages. Nothing is written to the pages or their site. */
export async function runReaderProfile(input: ReaderProfileInput, options: ReaderProfileOptions = {}): Promise<ReaderProfileReport> {
  validateInput(input);
  let browser = options.browser;
  let owned: Browser | undefined;
  if (browser === undefined) {
    try {
      owned = await (await import("playwright")).chromium.launch();
      browser = owned;
    } catch {
      browser = null;
    }
  }
  try {
    const pages: ReaderProfilePageReport[] = [];
    for (const page of input.pages) {
      if (browser === null) {
        pages.push(unknownPage(page.name, NO_BROWSER));
        continue;
      }
      try {
        pages.push(await measurePage(browser, page));
      } catch {
        pages.push(unknownPage(page.name, "The page could not be loaded or measured. Its checks were not run."));
      }
    }
    const checks = pages.flatMap((page) => page.checks);
    return {
      reportVersion: 1,
      profile: "reader-profile/v1",
      tool: "@velella/lateen/conformance",
      status: overall(checks),
      summary: {
        pass: checks.filter((check) => check.status === "pass").length,
        fail: checks.filter((check) => check.status === "fail").length,
        unknown: checks.filter((check) => check.status === "unknown").length,
      },
      pages,
      rules: READER_PROFILE_RULES,
    };
  } finally {
    await owned?.close();
  }
}

function markdownText(value: string): string {
  return value.replace(/[\\!"#$%&'()*+,\-./:;<=>?@\[\\\]^_`{|}~]/g, "\\$&").replace(/\r\n?|\n/g, " ");
}

/** Renders the report as plain Markdown without embedding page HTML or URLs. */
export function readerProfileMarkdown(report: ReaderProfileReport): string {
  if (report.reportVersion !== 1 || report.profile !== "reader-profile/v1" || report.tool !== "@velella/lateen/conformance") {
    throw new Error("unsupported reader profile report contract");
  }
  const lines = [
    "# Reader profile reader-profile/v1",
    "",
    `Status: **${report.status}** — ${report.summary.pass} passed, ${report.summary.fail} failed, ${report.summary.unknown} unknown.`,
    "",
    "| Page | Rule | Status | Message |",
    "| --- | --- | --- | --- |",
  ];
  for (const page of report.pages) {
    for (const check of page.checks) lines.push(`| ${markdownText(page.name)} | ${check.rule} | ${check.status} | ${markdownText(check.message)} |`);
  }
  return `${lines.join("\n")}\n`;
}

export type BidiProfileStatus = ReadinessStatus;

export interface BidiProfileRule {
  readonly id: string;
  readonly title: string;
  readonly method: string;
}

export const BIDI_PROFILE_RULES: readonly BidiProfileRule[] = [
  { id: "BP-001", title: "Page language and base direction", method: "Inspect the root language and direction with JavaScript disabled." },
  { id: "BP-010", title: "Markup isolation", method: "Inspect rendered bdi and dir elements and their computed bidi isolation." },
  { id: "BP-011", title: "No hidden bidi controls", method: "Scan document text for bidi embedding, override and isolate controls." },
  { id: "BP-020", title: "Code direction", method: "Inspect technical elements for left-to-right direction and isolation." },
  { id: "BP-030", title: "Quotation punctuation", method: "Inspect opposite-direction quotations for language, direction and isolation." },
  { id: "BP-040", title: "Numeral consistency", method: "Classify decimal digit scripts in visible text nodes." },
  { id: "BP-041", title: "Exact calendar value", method: "Validate complete ISO dates and isolated visible time values." },
  { id: "BP-050", title: "Mixed-direction prose", method: "Inspect direct text nodes and their isolating direction ancestors." },
  { id: "BP-060", title: "Mixed-direction reflow", method: "Compare root scrollWidth and clientWidth at 320 CSS pixels." },
];

export interface BidiProfilePageInput {
  readonly name: string;
  readonly html?: string;
  readonly url?: string;
}

export interface BidiProfileInput {
  readonly pages: readonly BidiProfilePageInput[];
}

export interface BidiProfileOptions {
  /** An existing Chromium browser. Null reports every check as unknown instead of launching one. */
  readonly browser?: Browser | null | undefined;
}

export interface BidiProfileCheck {
  readonly rule: string;
  readonly status: BidiProfileStatus;
  readonly message: string;
}

export interface BidiProfilePageReport {
  readonly name: string;
  readonly status: BidiProfileStatus;
  readonly checks: readonly BidiProfileCheck[];
}

export interface BidiProfileReport {
  readonly reportVersion: 1;
  readonly profile: "bidi-profile/v1";
  readonly tool: "@velella/lateen/conformance";
  readonly status: BidiProfileStatus;
  readonly summary: { readonly pass: number; readonly fail: number; readonly unknown: number };
  readonly pages: readonly BidiProfilePageReport[];
  readonly rules: readonly BidiProfileRule[];
}

function bidiPageReport(name: string, measured: Readonly<Record<string, BidiProfileCheck>>): BidiProfilePageReport {
  const checks = BIDI_PROFILE_RULES.map(
    (rule): BidiProfileCheck => measured[rule.id] ?? { rule: rule.id, status: "unknown", message: "This check did not run." },
  );
  return { name, status: overall(checks), checks };
}

function bidiUnknownPage(name: string, message: string): BidiProfilePageReport {
  return bidiPageReport(name, Object.fromEntries(BIDI_PROFILE_RULES.map((rule) => [rule.id, { rule: rule.id, status: "unknown", message }])));
}

function bidiBaselineChecks(): Record<string, BidiProfileCheck> {
  const check = (rule: string, ok: boolean, pass: string, fail: string): BidiProfileCheck => ({ rule, status: ok ? "pass" : "fail", message: ok ? pass : fail });
  const visible = (element: Element): boolean => {
    const style = getComputedStyle(element);
    const box = element.getBoundingClientRect();
    return style.display !== "none" && style.visibility !== "hidden" && box.width > 0 && box.height > 0;
  };
  const isolated = (element: Element): boolean => getComputedStyle(element).unicodeBidi === "isolate";
  const root = document.documentElement;
  const lang = root.lang.trim();
  const primary = lang.split("-")[0]?.toLowerCase() ?? "";
  const direction = (root.getAttribute("dir") ?? "").trim().toLowerCase();
  const rootDirectionOk = (direction === "ltr" || direction === "rtl") && (!["fa", "ar", "he"].includes(primary) || direction === "rtl");

  const directionIslands = [...document.querySelectorAll("bdi, [dir]")].filter((element) => element !== root && visible(element));
  const technical = [...document.querySelectorAll("pre, code, kbd, samp, var")].filter(visible);
  const quotations = [...document.querySelectorAll("q")].filter((element) => {
    if (!visible(element)) return false;
    const own = getComputedStyle(element).direction;
    const parent = element.parentElement === null ? "" : getComputedStyle(element.parentElement).direction;
    return own !== parent;
  });

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) textNodes.push(node as Text);
  const renderedText = textNodes.filter((node) => {
    const parent = node.parentElement;
    return parent !== null && visible(parent) && parent.closest("script, style") === null;
  });
  const mixedNumerals = renderedText.some((node) => {
    const text = node.data;
    return [/[0-9]/, /[٠-٩]/, /[۰-۹]/].filter((pattern) => pattern.test(text)).length > 1;
  });

  const validCalendar = (time: Element): boolean => {
    const value = time.getAttribute("datetime") ?? "";
    const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)?)?$/.exec(value);
    if (match === null) return false;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return false;
    if (isolated(time)) return true;
    const child = time.firstElementChild;
    return time.children.length === 1 && child?.tagName === "BDI" && visible(child) && isolated(child)
      && [...time.childNodes].every((node) => node.nodeType !== Node.TEXT_NODE || (node.textContent ?? "").trim() === "");
  };

  const strongDirection = (text: string): "ltr" | "rtl" | null => {
    for (const character of text) {
      if (/\p{Script=Latin}/u.test(character)) return "ltr";
      if (/\p{Script=Arabic}|\p{Script=Hebrew}/u.test(character)) return "rtl";
    }
    return null;
  };
  const ownDirection = (element: Element): "ltr" | "rtl" | null => {
    const declared = (element.getAttribute("dir") ?? "").toLowerCase();
    if (declared === "ltr" || declared === "rtl") return declared;
    if (element.tagName === "BDI" || declared === "auto") {
      const own = strongDirection(element.textContent ?? "");
      if (own !== null) return own;
    }
    const computed = getComputedStyle(element).direction;
    return computed === "rtl" ? "rtl" : "ltr";
  };
  const unisolatedProse = [...document.querySelectorAll("body *")].some((element) => {
    if (!visible(element) || element.closest("pre, code, kbd, samp, var, script, style") !== null) return false;
    const base = ownDirection(element);
    return [...element.childNodes].some((node) => {
      if (node.nodeType !== Node.TEXT_NODE) return false;
      const text = node.textContent ?? "";
      const latin = /\p{Script=Latin}/u.test(text);
      const rtl = /\p{Script=Arabic}|\p{Script=Hebrew}/u.test(text);
      return (latin && rtl) || (latin && base === "rtl") || (rtl && base === "ltr");
    });
  });

  return Object.fromEntries([
    check("BP-001", /^[a-zA-Z]{2,3}(?:-|$)/.test(lang) && rootDirectionOk, `The page language is ${lang} and its base direction is ${direction}.`, "The root language is invalid or its base direction does not match the language."),
    check("BP-010", directionIslands.every(isolated), `All ${directionIslands.length} direction islands are isolated.`, "A bdi or explicit dir element does not have computed unicode-bidi: isolate."),
    check("BP-011", !/[\u202A-\u202E\u2066-\u2069]/.test(document.body.textContent ?? ""), "Authored text contains no hidden bidi controls.", "Authored text contains a bidi embedding, override or isolate control character."),
    check("BP-020", technical.every((element) => getComputedStyle(element).direction === "ltr" && isolated(element)), `All ${technical.length} technical elements are left to right and isolated.`, "A pre, code, kbd, samp or var element is not left to right and isolated."),
    check("BP-030", quotations.every((element) => /^[a-zA-Z]{2,3}(?:-|$)/.test((element.getAttribute("lang") ?? "").trim()) && ["ltr", "rtl"].includes((element.getAttribute("dir") ?? "").toLowerCase()) && isolated(element)), `All ${quotations.length} opposite-direction quotations keep their language and punctuation isolated.`, "An opposite-direction q needs explicit lang and dir attributes and computed isolation."),
    check("BP-040", !mixedNumerals, "Visible text nodes use one decimal digit script at a time.", "A visible text node mixes ASCII, Arabic-Indic or Extended Arabic-Indic digits."),
    check("BP-041", [...document.querySelectorAll("time")].filter(visible).every(validCalendar), "Visible time elements have exact ISO dates and isolated display values.", "A time element has an incomplete or impossible date, or its visible value is not isolated."),
    check("BP-050", !unisolatedProse, "Opposite-direction prose has its own isolating direction element.", "A direct text node mixes directions or faces the opposite direction without its own bdi or dir element."),
  ].map((result) => [result.rule, result]));
}

async function measureBidiPage(browser: Browser, input: BidiProfilePageInput): Promise<BidiProfilePageReport> {
  const measured: Record<string, BidiProfileCheck> = {};
  const opened = await openPage(browser, input, { javaScriptEnabled: false });
  try {
    Object.assign(measured, await opened.page.evaluate(bidiBaselineChecks));
    await opened.page.setViewportSize({ width: 320, height: 900 });
    measured["BP-060"] = await opened.page.evaluate(() => {
      const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
      return { rule: "BP-060", status: overflow <= 1 ? "pass" : "fail", message: overflow <= 1 ? "The page reflows at 320 CSS pixels." : `The page overflows horizontally by ${overflow} CSS pixels.` };
    });
  } finally {
    await opened.context.close();
  }
  return bidiPageReport(input.name, measured);
}

/** Measures bidi-profile/v1 against independent HTML pages without modifying them or their sites. */
export async function runBidiProfile(input: BidiProfileInput, options: BidiProfileOptions = {}): Promise<BidiProfileReport> {
  validateInput(input, "bidi profile");
  let browser = options.browser;
  let owned: Browser | undefined;
  if (browser === undefined) {
    try {
      owned = await (await import("playwright")).chromium.launch();
      browser = owned;
    } catch {
      browser = null;
    }
  }
  try {
    const pages: BidiProfilePageReport[] = [];
    for (const page of input.pages) {
      if (browser === null) {
        pages.push(bidiUnknownPage(page.name, NO_BROWSER));
        continue;
      }
      try {
        pages.push(await measureBidiPage(browser, page));
      } catch {
        pages.push(bidiUnknownPage(page.name, "The page could not be loaded or measured. Its checks were not run."));
      }
    }
    const checks = pages.flatMap((page) => page.checks);
    return {
      reportVersion: 1,
      profile: "bidi-profile/v1",
      tool: "@velella/lateen/conformance",
      status: overall(checks),
      summary: {
        pass: checks.filter((check) => check.status === "pass").length,
        fail: checks.filter((check) => check.status === "fail").length,
        unknown: checks.filter((check) => check.status === "unknown").length,
      },
      pages,
      rules: BIDI_PROFILE_RULES,
    };
  } finally {
    await owned?.close();
  }
}

/** Renders a bidi report as escaped plain Markdown without embedding page HTML or URLs. */
export function bidiProfileMarkdown(report: BidiProfileReport): string {
  if (report.reportVersion !== 1 || report.profile !== "bidi-profile/v1" || report.tool !== "@velella/lateen/conformance") {
    throw new Error("unsupported bidi profile report contract");
  }
  const lines = [
    "# Bidi profile bidi-profile/v1",
    "",
    `Status: **${report.status}** — ${report.summary.pass} passed, ${report.summary.fail} failed, ${report.summary.unknown} unknown.`,
    "",
    "| Page | Rule | Status | Message |",
    "| --- | --- | --- | --- |",
  ];
  for (const page of report.pages) {
    for (const check of page.checks) lines.push(`| ${markdownText(page.name)} | ${check.rule} | ${check.status} | ${markdownText(check.message)} |`);
  }
  return `${lines.join("\n")}\n`;
}


export type PublicReportProfileStatus = ReadinessStatus | "not-run" | "stale" | "not-applicable";

export interface PublicReportProfileRule {
  readonly id: string;
  readonly title: string;
  readonly method: string;
}

export const PUBLIC_REPORT_PROFILE_RULES: readonly PublicReportProfileRule[] = [
  { id: "PRP-001", title: "Official ReportSet input", method: "Validate untrusted JSON with the installed Mizzen report-set schema." },
  { id: "PRP-002", title: "Stable identities and safe evidence", method: "Check unique run and check IDs, comparison references and credential-free HTTPS evidence." },
  { id: "PRP-010", title: "Executed outcomes", method: "Map only explicit passed and failed outcomes to pass and fail." },
  { id: "PRP-011", title: "Execution and applicability", method: "Map absent and skipped checks to not-run unless explicitly not applicable." },
  { id: "PRP-020", title: "Evidence and coverage", method: "Require run evidence and complete coverage for every claimed pass." },
  { id: "PRP-021", title: "Scope and freshness", method: "Compare exact scope and revision and measure whole UTC calendar days." },
  { id: "PRP-030", title: "Aggregation and six counts", method: "Apply fail, stale, unknown, not-run, pass and not-applicable precedence." },
  { id: "PRP-031", title: "Safe equivalent reports", method: "Render the same view model as escaped plain Markdown without evidence URLs." },
  { id: "PRP-040", title: "Zero page assets", method: "Keep the reader in the Node-only conformance export." },
];

export interface PublicReportProfileInput {
  /** Untrusted JSON in Mizzen's official ReportSet version 1 format. */
  readonly report: unknown;
  /** The exact scope a current pass must name. */
  readonly scope: string;
  /** The exact revision a current pass must name, when revision freshness is requested. */
  readonly revision?: string;
  /** Expected check IDs. An absent expected check is not-run. */
  readonly checks: readonly string[];
  /** Expected check IDs that need no execution or evidence. */
  readonly notApplicable?: readonly string[];
  /** Fixed ISO calendar day for freshness; required together with maxAgeDays. */
  readonly asOf?: string;
  /** Maximum whole-day age; required together with asOf. */
  readonly maxAgeDays?: number;
}

export interface PublicReportProfileCheck {
  readonly id: string;
  readonly status: PublicReportProfileStatus;
  readonly message: string;
}

export interface PublicReportProfileRun {
  readonly id: string;
  readonly tool: string;
  readonly scope: string;
  readonly revision?: string;
  readonly date?: string;
  readonly coverage: ReportRun["coverage"];
  readonly status: PublicReportProfileStatus;
  readonly evidence: readonly string[];
  readonly checks: readonly PublicReportProfileCheck[];
}

export interface PublicReportProfileReport {
  readonly reportVersion: 1;
  readonly profile: "public-report-profile/v1";
  readonly tool: "@velella/lateen/conformance";
  readonly title: string;
  readonly status: PublicReportProfileStatus;
  readonly summary: Readonly<Record<PublicReportProfileStatus, number>>;
  readonly rules: readonly PublicReportProfileRule[];
  readonly runs: readonly PublicReportProfileRun[];
}

const PUBLIC_REPORT_STATUSES = ["pass", "fail", "unknown", "not-run", "stale", "not-applicable"] as const;

function publicReportDay(value: string, timestamp = false): number | undefined {
  const pattern = timestamp
    ? /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z)?$/
    : /^\d{4}-\d{2}-\d{2}$/;
  if (!pattern.test(value) || !Number.isFinite(Date.parse(value))) return undefined;
  const [year, month, day] = value.slice(0, 10).split("-").map(Number) as [number, number, number];
  const time = Date.UTC(year, month - 1, day);
  const date = new Date(time);
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return undefined;
  return Math.floor(time / 86_400_000);
}

function validatePublicReportOptions(input: PublicReportProfileInput): void {
  if (typeof input.scope !== "string" || input.scope.trim() === "") throw new Error("public report profile needs a non-empty scope");
  if (!Array.isArray(input.checks) || input.checks.length === 0) throw new Error("public report profile needs at least one expected check");
  if (input.checks.some((id) => typeof id !== "string" || id.trim() === "")) throw new Error("public report profile needs non-empty expected check IDs");
  if (new Set(input.checks).size !== input.checks.length) throw new Error("public report profile needs unique expected check IDs");
  const notApplicable = input.notApplicable ?? [];
  if (new Set(notApplicable).size !== notApplicable.length || notApplicable.some((id) => !input.checks.includes(id))) {
    throw new Error("public report profile notApplicable must be a unique subset of checks");
  }
  if (input.revision !== undefined && input.revision.trim() === "") throw new Error("public report profile revision must be non-empty");
  if ((input.asOf === undefined) !== (input.maxAgeDays === undefined)) throw new Error("public report profile asOf and maxAgeDays must be supplied together");
  if (input.asOf !== undefined && publicReportDay(input.asOf) === undefined) throw new Error("public report profile asOf must be a valid ISO date");
  if (input.maxAgeDays !== undefined && (!Number.isInteger(input.maxAgeDays) || input.maxAgeDays < 0)) {
    throw new Error("public report profile maxAgeDays must be a non-negative integer");
  }
}

function validatePublicReportSemantics(report: ReportSet): void {
  const runIds = new Set<string>();
  for (const run of report.runs) {
    if (runIds.has(run.id)) throw new Error("public report profile needs unique run IDs");
    runIds.add(run.id);
    const checkIds = new Set<string>();
    for (const check of run.checks) {
      if (checkIds.has(check.id)) throw new Error(`public report profile needs unique check IDs in run ${run.id}`);
      checkIds.add(check.id);
    }
    if (run.date !== undefined && publicReportDay(run.date, true) === undefined) throw new Error(`run ${run.id} has an invalid recording date`);
    for (const evidence of [...run.evidence ?? [], ...run.findings.flatMap((finding) => finding.evidence ?? [])]) {
      const url = new URL(evidence);
      if (url.username !== "" || url.password !== "") throw new Error(`run ${run.id} evidence URLs must be HTTPS without credentials`);
    }
  }
  for (const comparison of report.comparisons) {
    if (!runIds.has(comparison.base) || !runIds.has(comparison.head)) throw new Error("public report profile comparison names an unknown run");
  }
}

function publicReportOverall(checks: readonly { readonly status: PublicReportProfileStatus }[]): PublicReportProfileStatus {
  for (const status of ["fail", "stale", "unknown", "not-run"] as const) {
    if (checks.some((check) => check.status === status)) return status;
  }
  return checks.some((check) => check.status === "pass") ? "pass" : checks.length === 0 ? "unknown" : "not-applicable";
}

function publicReportCheck(
  run: ReportRun,
  check: ReportRun["checks"][number] | undefined,
  input: PublicReportProfileInput,
): PublicReportProfileCheck {
  const id = check?.id ?? "";
  const notApplicable = input.notApplicable?.includes(id) ?? false;
  const stale = run.scope !== input.scope
    ? `Run scope ${run.scope} does not match the requested scope.`
    : input.revision !== undefined && run.revision !== input.revision
      ? "Run revision does not match the requested revision."
      : undefined;
  const runDay = run.date === undefined ? undefined : publicReportDay(run.date, true);
  const asOfDay = input.asOf === undefined ? undefined : publicReportDay(input.asOf);
  const age = runDay === undefined || asOfDay === undefined ? undefined : asOfDay - runDay;
  const old = age !== undefined && input.maxAgeDays !== undefined && age > input.maxAgeDays;
  if (notApplicable && (stale !== undefined || old)) return { id, status: "not-applicable", message: "The caller explicitly declared this check not applicable." };
  if (stale !== undefined || old) return { id, status: "stale", message: stale ?? "The run is older than the requested freshness limit." };
  if (check?.status === "failed") return { id, status: "fail", message: check.detail ?? "The producer reported a failed check." };
  if (notApplicable) return { id, status: "not-applicable", message: "The caller explicitly declared this check not applicable." };
  if (check === undefined) return { id, status: "not-run", message: "The expected check was not reported; it was not run." };
  if (check.status === "skipped") return { id, status: "not-run", message: check.detail ?? "The producer skipped this check; it was not run." };
  if (check.status === "unknown") return { id, status: "unknown", message: check.detail ?? "The producer reported no trustworthy result." };
  if ((run.evidence?.length ?? 0) === 0) return { id, status: "unknown", message: "The claimed pass has no run-level evidence." };
  if (run.coverage !== "complete") return { id, status: "unknown", message: `The claimed pass has ${run.coverage} coverage.` };
  if (input.asOf !== undefined && (runDay === undefined || age === undefined || age < 0)) {
    return { id, status: "unknown", message: runDay === undefined ? "Freshness was requested but the run has no recording date." : "The run recording date is in the future." };
  }
  return { id, status: "pass", message: check.detail ?? "The check passed with current, complete evidence." };
}

function publicReportRun(run: ReportRun, input: PublicReportProfileInput): PublicReportProfileRun {
  const reported = run.checks.map((check) => publicReportCheck(run, check, input));
  const reportedIds = new Set(run.checks.map((check) => check.id));
  const missing = input.checks.filter((id) => !reportedIds.has(id)).map((id) => ({ id, status: "skipped" as const }));
  const checks = [...reported, ...missing.map((check) => publicReportCheck(run, check, input))];
  return {
    id: run.id,
    tool: run.tool,
    scope: run.scope,
    ...(run.revision === undefined ? {} : { revision: run.revision }),
    ...(run.date === undefined ? {} : { date: run.date }),
    coverage: run.coverage,
    status: publicReportOverall(checks),
    evidence: [...run.evidence ?? []],
    checks,
  };
}

/** Reads an independent Mizzen ReportSet without turning unrun, stale or unsupported checks into passes. */
export async function runPublicReportProfile(input: PublicReportProfileInput): Promise<PublicReportProfileReport> {
  validatePublicReportOptions(input);
  const packageJson = fileURLToPath(import.meta.resolve("@velella/mizzen/package.json"));
  const schema = JSON.parse(await readFile(resolve(dirname(packageJson), "schema/report-set.schema.json"), "utf8")) as JsonSchema;
  const problems = validateJsonSchema(schema, input.report);
  if (problems.length > 0) throw new Error(`public report profile input must satisfy the official ReportSet schema: ${problems.join("; ")}`);
  const source = input.report as ReportSet;
  validatePublicReportSemantics(source);
  const runs = source.runs.map((run) => publicReportRun(run, input));
  const checks = runs.flatMap((run) => run.checks);
  return {
    reportVersion: 1,
    profile: "public-report-profile/v1",
    tool: "@velella/lateen/conformance",
    title: source.title,
    status: publicReportOverall(runs),
    summary: Object.fromEntries(PUBLIC_REPORT_STATUSES.map((status) => [status, checks.filter((check) => check.status === status).length])) as Record<PublicReportProfileStatus, number>,
    rules: PUBLIC_REPORT_PROFILE_RULES,
    runs,
  };
}

/** Renders a public report profile result as escaped plain Markdown without reproducing evidence URLs. */
export function publicReportProfileMarkdown(report: PublicReportProfileReport): string {
  if (report.reportVersion !== 1 || report.profile !== "public-report-profile/v1" || report.tool !== "@velella/lateen/conformance") {
    throw new Error("unsupported public report profile report contract");
  }
  const lines = [
    `# ${markdownText(report.title)} — public-report-profile/v1`,
    "",
    `Status: **${report.status}** — ${PUBLIC_REPORT_STATUSES.map((status) => `${report.summary[status]} ${status}`).join(", ")}.`,
    "",
    "| Run | Check | Status | Message |",
    "| --- | --- | --- | --- |",
  ];
  for (const run of report.runs) {
    for (const check of run.checks) lines.push(`| ${markdownText(run.id)} | ${markdownText(check.id)} | ${check.status} | ${markdownText(check.message)} |`);
  }
  return `${lines.join("\n")}\n`;
}

export {
  CONFORMANCE_EXPORT_RULES,
  conformanceMarkdown,
  runConformance,
} from "./conformance-export.ts";
export type {
  ConformanceInput,
  ConformanceOptions,
  ConformanceReport,
  ConformanceResult,
  ConformanceRule,
  ConformanceStatus,
  ConformanceSuiteReport,
} from "./conformance-export.ts";

export {
  LOCALIZATION_CONTRACT_RULES,
  localizationContractMarkdown,
  runLocalizationContract,
} from "./localization-contract.ts";
export type {
  LocalizationAuthorString,
  LocalizationCase,
  LocalizationCatalog,
  LocalizationContractCheck,
  LocalizationContractInput,
  LocalizationContractReport,
  LocalizationContractRule,
  LocalizationContractStatus,
  LocalizationDirection,
  LocalizationPlural,
} from "./localization-contract.ts";

export { RTL_DATES_RULES, rtlDatesMarkdown, runRtlDates } from "./rtl-dates.ts";
export type {
  RtlDateCalendar,
  RtlDateCase,
  RtlDateDirection,
  RtlDateOrder,
  RtlDateOrderDirection,
  RtlDatesCheck,
  RtlDatesInput,
  RtlDatesReport,
  RtlDatesRule,
  RtlDatesStatus,
  RtlDateViewModel,
} from "./rtl-dates.ts";

export { createDocsHealthDashboard, type DocsHealthDashboardInput } from "./docs-health-dashboard-build.ts";
export { docsHealthDashboardJson, parseDocsHealthDashboard, type DocsHealthDashboard, type DocsHealthCard } from "./docs-health-dashboard.ts";
