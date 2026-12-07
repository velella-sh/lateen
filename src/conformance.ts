/// <reference lib="dom" />

import type { ReadinessStatus } from "@velella/mizzen/contracts";
import type { Browser, BrowserContext, Page } from "playwright";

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

function validateInput(input: ReaderProfileInput): void {
  if (!Array.isArray(input.pages) || input.pages.length === 0) throw new Error("reader profile needs at least one page");
  const names = new Set<string>();
  for (const page of input.pages) {
    if (typeof page.name !== "string" || page.name.trim() === "") throw new Error("reader profile needs a non-empty page name");
    if (names.has(page.name)) throw new Error("reader profile needs unique page names");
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
  return value.replace(/\\/g, "\\\\").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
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
