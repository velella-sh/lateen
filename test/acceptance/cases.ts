import assert from "node:assert/strict";
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "playwright";

/**
 * The public acceptance cases: one small, data-driven Playwright check per shipped feature.
 *
 * Every case builds against the acceptance site as a consumer sees it — the theme is installed
 * from the packed tarball, the site names it in `theme.name`, and the installed `mizzen` command
 * builds it — so a case cannot pass by reaching into the repository checkout.
 */

/** One visible expectation on a page. Count zero means the selector must not exist. */
export interface Expectation {
  readonly selector: string;
  /** Exact number of matching elements. Omitted: at least one. */
  readonly count?: number;
  /** The element's text must contain this text. */
  readonly text?: string;
  /** The first element's `href` must contain this text. */
  readonly hrefIncludes?: string;
  /** Count hidden elements too. Default `false`, so a case sees what a reader sees. */
  readonly visible?: boolean;
}

/** One interaction, run before the post-action expectations. */
export interface Action {
  readonly selector: string;
  /** Fill the matching input with this text. */
  readonly fill?: string;
  /** Click the matching element. */
  readonly click?: true;
}

/** One step of a keyboard journey. */
export type Step =
  /** Move focus to the first matching element. */
  | { readonly focus: string }
  /** Press a key on whatever has focus. */
  | { readonly press: string }
  /** The focused element matches this selector. */
  | { readonly focused: string }
  /** These expectations hold, after the page settles. */
  | { readonly expect: readonly Expectation[] };

/** A keyboard path through a feature, run in a fresh page with scripting on or off. */
export interface Journey {
  readonly name: string;
  /** Whether JavaScript runs. A feature that claims to work without script runs both. */
  readonly javaScript: boolean;
  readonly steps: readonly Step[];
}

/** One executable acceptance case. */
export interface AcceptanceCase {
  /** The name the feature ledger references. */
  readonly name: string;
  /** URL path on the built acceptance site. */
  readonly path: string;
  /** Expectations checked before the action. */
  readonly expect: readonly Expectation[];
  /** The action that proves the feature works, if any. */
  readonly action?: Action;
  /** Expectations checked after the action. */
  readonly after?: readonly Expectation[];
  /** Keyboard journeys, each run in a fresh page after the expectations above hold. */
  readonly journeys?: readonly Journey[];
  readonly javaScript?: boolean;
  readonly verify?: (page: Page) => Promise<void>;
}

export const CASES: readonly AcceptanceCase[] = [
  {
    name: "docs-health-dashboard",
    path: "/docs-health/",
    javaScript: false,
    expect: [
      { selector: ".docs-health-dashboard[data-revision='0123abcd'][data-status=fail]" },
      { selector: "[data-health-card]", count: 5 },
      { selector: "[data-check=visual][data-status=not-run]", count: 1 },
      { selector: "[data-health-card] footer a:first-child", count: 5, hrefIncludes: "/0123abcd/report-set.json" },
      { selector: ".docs-health-meta a", hrefIncludes: "/0123abcd/dashboard.json" },
    ],
    verify: async (page) => {
      const dashboard = page.locator(".docs-health-dashboard");
      await page.setViewportSize({ width: 320, height: 800 });
      assert.ok(await dashboard.evaluate((element) => element.scrollWidth <= element.clientWidth + 1));
      await dashboard.getByRole("link").first().focus();
      assert.ok(await dashboard.getByRole("link").first().evaluate((element) => element === document.activeElement));
    },
  },
  {
    name: "mcp-connect",
    path: "/mcp-connect/",
    expect: [{ selector: ".mcp-connect [role=tab]", count: 4 }],
    journeys: [{
      name: "all local configuration commands remain visible without script",
      javaScript: false,
      steps: [{ expect: [{ selector: ".mcp-connect .code-tabs-panel pre", count: 4 }] }],
    }],
    verify: async (page) => {
      await page.getByRole("tab", { name: "VS Code" }).click();
      const command = 'npx --no-install mizzen mcp "$(pwd)" --print-config vscode';
      assert.equal((await page.locator(".mcp-connect .code-tabs-panel:visible pre").innerText()).trim(), command);
      await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
      await page.locator(".mcp-connect .code-tabs-panel:visible .code-copy").click();
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), command);
    },
  },
  {
    name: "personal-reading-view",
    path: "/personal-reading-view/",
    expect: [{ selector: ".reading-view-settings" }, { selector: ".reading-view-sample h2", text: "Reading sample" }],
    journeys: [{
      name: "the static sample is complete",
      javaScript: false,
      steps: [{ expect: [
        { selector: ".reading-view-sample p", text: "without JavaScript" },
        { selector: ".reading-view-settings", count: 0 },
      ] }],
    }],
    verify: async (page) => {
      const url = new URL(page.url());
      const size = page.getByRole("combobox", { name: "Text size" });
      const sample = page.locator(".reading-view-sample");
      const settings = page.locator(".reading-view-settings");
      const chevron = settings.locator("summary svg");
      assert.equal(await chevron.evaluate((element) => getComputedStyle(element).transitionProperty), "rotate");
      await settings.locator("summary").focus();
      await page.keyboard.press("Enter");
      assert.equal(await size.isVisible(), false);
      await page.keyboard.press("Enter");
      await page.keyboard.press("Tab");
      assert.equal(await size.evaluate((select) => select === document.activeElement), true);

      await size.selectOption("large");
      await page.reload();
      assert.equal(await size.inputValue(), "large");

      const shared = new URL(url);
      shared.hash = "reading=1&size=extra-large&width=wide&density=relaxed&motion=reduced";
      await page.goto(shared.href);
      assert.equal(await size.inputValue(), "extra-large");
      assert.equal(await sample.evaluate((element) => getComputedStyle(element).transitionProperty), "none");
      assert.equal(await chevron.evaluate((element) => getComputedStyle(element).transitionDuration), "0s");
      assert.ok(await sample.evaluate((element) => parseFloat(getComputedStyle(element).fontSize) > 20));
      await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
      await page.getByRole("button", { name: "Copy preview link" }).click();
      await page.getByText("Preview link copied.", { exact: true }).waitFor();
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), shared.href);

      const browser = page.context().browser();
      assert.ok(browser);
      const recipient = await browser.newContext();
      try {
        const preview = await recipient.newPage();
        await preview.goto(shared.href);
        const recipientSize = preview.getByRole("combobox", { name: "Text size" });
        assert.equal(await recipientSize.inputValue(), "extra-large");
        await preview.goto(url.href);
        assert.equal(await recipientSize.inputValue(), "default");
      } finally {
        await recipient.close();
      }

      // WCAG reflow: a 1280 CSS px starting viewport at 400% has 320 CSS px of available width.
      await page.setViewportSize({ width: 320, height: 640 });
      await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
      const assertReflow = async (view: Page) => {
        assert.equal(await view.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        assert.equal(await view.locator("[data-reading-view]").evaluate((element) =>
          element.scrollWidth <= element.clientWidth), true);
      };
      await assertReflow(page);
      await page.emulateMedia({ media: "print" });
      assert.equal(await settings.isVisible(), false);
      assert.equal(await sample.isVisible(), true);
      await page.emulateMedia({ media: "screen" });

      const invalid = new URL(url);
      invalid.hash = "reading=2&size=%3Cimg%20src=x%3E&width=javascript:alert(1)&density=compact&motion=system";
      await page.goto(invalid.href);
      await settings.getByText(/preview link is invalid/).waitFor();
      assert.equal(await size.inputValue(), "large");
      assert.equal(await settings.locator("img").count(), 0);
      await page.getByRole("button", { name: "Reset", exact: true }).click();
      await page.reload();
      assert.equal(new URL(page.url()).hash, "");
      assert.equal(await size.inputValue(), "default");
      assert.equal(await sample.evaluate((element) => getComputedStyle(element).transitionDuration), "0s");

      const previewScript = page.locator('script[src*="/personal-reading-view/"]');
      const loadsPreviewStyles = () => page.locator('link[rel="stylesheet"]').evaluateAll(async (links) => {
        const stylesheets = await Promise.all(links.map(async (link) => {
          const response = await fetch((link as HTMLLinkElement).href);
          return response.text();
        }));
        return stylesheets.some((css) => css.includes(".reading-view-settings"));
      });
      assert.equal(await previewScript.count(), 1);
      assert.equal(await loadsPreviewStyles(), true);
      await page.goto(new URL("../page-tools/", url).href);
      assert.equal(await previewScript.count(), 0);
      assert.equal(await loadsPreviewStyles(), false);

      await page.goto(new URL("../personal-reading-view-rtl/", url).href);
      const rtlSize = page.getByRole("combobox", { name: "اندازهٔ متن" });
      assert.equal(await rtlSize.evaluate((element) => getComputedStyle(element).direction), "rtl");
      await rtlSize.selectOption("extra-large");
      await assertReflow(page);
      const { violations } = await new AxeBuilder({ page }).include("[data-reading-view]").analyze();
      assert.deepEqual(violations.map(({ id }) => id), []);
    },
  },
  {
    name: "page-tools",
    path: "/page-tools/",
    expect: [{ selector: "[data-page-tool] input", count: 1 }],
    action: { selector: "[data-page-tool] input", fill: "hello from the tool" },
    after: [{ selector: "[data-page-tool-out]", text: "hello from the tool" }],
  },
  {
    name: "theme-studio-share",
    path: "/theme-studio/#studio=v1&preset=clay&accent=%230b6e4f&radius=small&density=compact&mode=dark",
    expect: [
      { selector: "[data-studio-preview]" },
      { selector: "[data-studio-share]", text: "Copy link" },
    ],
    verify: async (page) => {
      assert.equal(await page.getByRole("combobox", { name: "Preset", exact: true }).inputValue(), "clay");
      assert.equal(await page.getByLabel("Accent color", { exact: true }).inputValue(), "#0b6e4f");
      assert.equal(await page.getByRole("button", { name: "Dark", exact: true }).getAttribute("aria-pressed"), "true");
      const yaml = await page.locator("[data-studio-yaml]").innerText();
      assert.match(yaml, /accent: "#0b6e4f"/);
      assert.match(yaml, /radius: "small"/);
      assert.match(yaml, /density: "compact"/);

      const invalidUrl = new URL(page.url());
      invalidUrl.hash = "#studio=v1&preset=clay&accent=%230b6e4f&radius=huge&unknown=1";
      const browser = page.context().browser();
      assert.ok(browser);
      const clean = await browser.newContext();
      const invalid = await clean.newPage();
      try {
        await invalid.goto(invalidUrl.href);
        const notice = invalid.locator("[data-studio-share-notice]");
        await notice.waitFor();
        assert.match(await notice.innerText(), /corner radius, unknown fields/);
        assert.equal(await invalid.getByLabel("Accent color", { exact: true }).inputValue(), "#0b6e4f");
        await invalid.getByText("More settings", { exact: true }).click();
        assert.equal(await invalid.getByRole("combobox", { name: "Corner radius", exact: true }).inputValue(), "large");
        assert.equal(invalid.url().includes("radius=huge"), false);
        assert.equal(invalid.url().includes("unknown=1"), false);
      } finally {
        await clean.close();
      }
    },
  },
  {
    name: "math",
    path: "/math/",
    expect: [
      { selector: 'math[display="inline"]', count: 2 },
      { selector: 'math[display="block"]', count: 1 },
      { selector: 'math[display="block"]', text: "ab=c" },
    ],
  },
  {
    name: "gallery",
    path: "/gallery/",
    expect: [
      { selector: ".gallery-item", count: 2 },
      { selector: ".gallery-facet", count: 1 },
    ],
    action: { selector: 'a[data-gallery-filter][data-gallery-value="Ada"]', click: true },
    after: [{ selector: ".gallery-item", count: 1 }],
  },
  {
    name: "report-issue",
    path: "/report-issue/",
    expect: [{ selector: ".doc-tools > summary" }],
    action: { selector: ".doc-tools > summary", click: true },
    after: [{ selector: '.doc-tools a:text-is("Report a problem with this page")', hrefIncludes: "/issues/new?title=" }],
  },
  {
    name: "blog",
    path: "/blog/archive/",
    expect: [
      { selector: ".blog-item", count: 2 },
      { selector: ".blog-item-title a", text: "A newer post" },
      { selector: "time[datetime]", text: "10 March 2026" },
    ],
  },
  {
    name: "versions",
    path: "/versions/",
    expect: [
      { selector: ".versions-item", count: 3 },
      { selector: 'a[href="/v1/"]', count: 1 },
    ],
  },
  {
    name: "overrides",
    path: "/overrides/",
    expect: [
      { selector: ".overrides-probe", count: 1 },
      { selector: ".overrides-probe", text: "Site guides" },
    ],
  },
  {
    name: "api-reference",
    path: "/reference/ping/",
    expect: [
      { selector: ".api-reference-method", text: "GET" },
      { selector: ".api-reference-path", text: "/ping" },
      { selector: ".api-reference-status", text: "200" },
    ],
    journeys: [
      {
        name: "request sample keyboard navigation", javaScript: true,
        steps: [
          { focus: ".api-reference-samples [role=tab]" },
          { press: "End" },
          { focused: ".api-reference-samples [role=tab][aria-selected='true']" },
          { expect: [{ selector: ".api-reference-samples pre", text: "import requests", count: 1 }] },
        ],
      },
      {
        name: "all request samples without scripting", javaScript: false,
        steps: [{ expect: [
          { selector: ".api-reference-samples [role=tablist]", count: 0 },
          { selector: ".api-reference-samples pre", count: 3 },
        ] }],
      },
    ],
    verify: async (page) => {
      await page.setViewportSize({ width: 320, height: 800 });
      const samples = page.locator(".api-reference-samples");
      assert.ok(await samples.evaluate((element) => element.scrollWidth <= element.clientWidth + 1));
      const copy = samples.getByRole("button", { name: "Copy", exact: true });
      await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
      const expected = await samples.locator("pre:visible code").textContent();
      await copy.click();
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), expected);
    },
  },
  {
    name: "code-annotations",
    path: "/annotations/",
    expect: [
      { selector: ".code-title", text: "answer.ts" },
      { selector: "pre.code .highlighted", count: 1 },
      { selector: "details.code-annotations summary", text: "Annotations (1)" },
    ],
    action: { selector: "details.code-annotations summary", click: true },
    after: [{ selector: "details.code-annotations a", hrefIncludes: "-line-2" }],
  },
  {
    name: "image-zoom",
    path: "/image-zoom/",
    expect: [
      { selector: ".figure-zoom", count: 6 },
      { selector: ".figure-zoom-panel", count: 0 },
    ],
    journeys: [
      { name: "with script", javaScript: true, steps: [
          {"focus": "button[popovertarget=\"image-zoom-1\"]"},
          {"press": "Enter"},
          {"expect": [{"selector": "#image-zoom-1", "count": 1}]},
          {"press": "Escape"},
          {"expect": [{"selector": "#image-zoom-1", "count": 0}]},
          {"focused": "button[popovertarget=\"image-zoom-1\"]"},
          {"focus": "button[popovertarget=\"paired-zoom\"]"},
          {"press": "Enter"},
          {"expect": [{"selector": "#paired-zoom", "count": 1}]},
          {"press": "Escape"},
          {"expect": [{"selector": "#paired-zoom", "count": 0}]},
          {"focused": "button[popovertarget=\"paired-zoom\"]"},
          {"focus": "button[popovertarget=\"mermaid-zoom\"]"},
          {"press": "Enter"},
          {"expect": [{"selector": "#mermaid-zoom", "count": 1}]},
          {"press": "Escape"},
          {"expect": [{"selector": "#mermaid-zoom", "count": 0}]},
          {"focused": "button[popovertarget=\"mermaid-zoom\"]"},
          {"focus": "button[popovertarget=\"set-zoom-1\"]"},
          {"press": "Enter"},
          {"expect": [{"selector": "#set-zoom-1", "count": 1}]},
          {"focus": "#set-zoom-1 .figure-zoom-next"},
          {"press": "Enter"},
          {"expect": [{"selector": "#set-zoom-2", "count": 1}]},
          {"focus": "#set-zoom-2 .figure-zoom-next"},
          {"press": "Enter"},
          {"expect": [{"selector": "#set-zoom-3", "count": 1}]},
          {"focus": "#set-zoom-3 .figure-zoom-prev"},
          {"press": "Enter"},
          {"expect": [{"selector": "#set-zoom-2", "count": 1}, {"selector": ".figure-zoom-panel", "count": 1}]},
          {"press": "Escape"},
          {"expect": [{"selector": ".figure-zoom-panel", "count": 0}]},
          {"focused": "button[popovertarget=\"set-zoom-1\"]"},
        ] },
      { name: "without script", javaScript: false, steps: [
          {"focus": "button[popovertarget=\"image-zoom-1\"]"},
          {"press": "Enter"},
          {"expect": [{"selector": "#image-zoom-1", "count": 1}]},
          {"press": "Escape"},
          {"expect": [{"selector": "#image-zoom-1", "count": 0}]},
          {"focused": "button[popovertarget=\"image-zoom-1\"]"},
          {"focus": "button[popovertarget=\"paired-zoom\"]"},
          {"press": "Enter"},
          {"expect": [{"selector": "#paired-zoom", "count": 1}]},
          {"press": "Escape"},
          {"expect": [{"selector": "#paired-zoom", "count": 0}]},
          {"focused": "button[popovertarget=\"paired-zoom\"]"},
          {"focus": "button[popovertarget=\"mermaid-zoom\"]"},
          {"press": "Enter"},
          {"expect": [{"selector": "#mermaid-zoom", "count": 1}]},
          {"press": "Escape"},
          {"expect": [{"selector": "#mermaid-zoom", "count": 0}]},
          {"focused": "button[popovertarget=\"mermaid-zoom\"]"},
          {"focus": "button[popovertarget=\"set-zoom-1\"]"},
          {"press": "Enter"},
          {"expect": [{"selector": "#set-zoom-1", "count": 1}]},
          {"focus": "#set-zoom-1 .figure-zoom-next"},
          {"press": "Enter"},
          {"expect": [{"selector": "#set-zoom-2", "count": 1}]},
          {"focus": "#set-zoom-2 .figure-zoom-next"},
          {"press": "Enter"},
          {"expect": [{"selector": "#set-zoom-3", "count": 1}]},
          {"press": "Escape"},
          {"press": "Escape"},
          {"press": "Escape"},
          {"expect": [{"selector": ".figure-zoom-panel", "count": 0}]},
        ] },
    ],
  },
  {
    name: "toc-control",
    path: "/toc/",
    expect: [
      // The list holds six links; a deep outline shows only the branch being read, so the visible count is smaller.
      { selector: ".toc a", count: 6, visible: false },
      { selector: '.toc a[href="#first-deep"]', count: 1, visible: false },
      { selector: '.toc a[href="#left-out"]', count: 0 },
      { selector: "#left-out", count: 1 },
      { selector: ".toc-fold a", count: 6, visible: false },
    ],
    journeys: [
      { name: "with script", javaScript: true, steps: [
          {"focus": ".doc-tools > summary"},
          {"press": "Enter"},
          {"expect": [{"selector": ".page-tools-outline[aria-expanded=\"true\"]", "count": 1}]},
          {"focus": ".page-tools-outline"},
          {"press": "Enter"},
          {"expect": [{"selector": ".toc[data-collapsed]", "count": 1}, {"selector": ".page-tools-outline[aria-expanded=\"false\"]", "count": 1}, {"selector": ".toc a", "count": 0}, {"selector": ".toc-toggle[aria-expanded=\"false\"]", "count": 1}]},
          {"focus": ".toc-toggle"},
          {"press": "Space"},
          {"expect": [{"selector": ".toc[data-collapsed]", "count": 0}, {"selector": ".page-tools-outline[aria-expanded=\"true\"]", "count": 1}, {"selector": ".toc a", "count": 6, "visible": false}]},
        ] },
      { name: "without script", javaScript: false, steps: [
          {"expect": [{"selector": ".toc-toggle", "count": 0}, {"selector": ".page-tools-outline", "count": 0}, {"selector": ".toc a", "count": 6}, {"selector": ".toc[data-collapsed]", "count": 0}]},
        ] },
    ],
  },
  {
    name: "check-report-run",
    path: "/checks/runs/after/",
    javaScript: false,
    expect: [
      { selector: "[data-report-view=run] tbody", text: "Unknown" },
      { selector: "[data-report-view=run] tbody", text: "The sample has no recorded signature result." },
    ],
    async verify(page) {
      const download = page.getByRole("link", { name: "Download report data (JSON)" });
      const href = await download.getAttribute("href");
      assert(href);
      const response = await page.request.get(new URL(href, page.url()).href);
      assert.equal(response.ok(), true);
      const report = await response.json();
      assert.equal(report.runs.find((run: { id: string }) => run.id === "after").findings[0].severity, "unknown");
      const real = report.runs.find((run: { id: string }) => run.id === "installed-run");
      assert(real.checks.some((check: { id: string }) => check.id === "content"));
      await page.emulateMedia({ media: "print" });
      assert.equal(await page.getByRole("table", { name: "Recorded findings" }).isVisible(), true);
    },
  },
  {
    name: "check-report-comparison",
    path: "/checks/compare/before/after/",
    javaScript: false,
    expect: [{ selector: "[data-report-view=comparison] tbody", text: "Resolved" }],
    async verify(page) {
      const before = page.getByRole("link", { name: "Before: before" });
      await before.focus();
      await page.keyboard.press("Enter");
      await page.waitForURL("**/checks/runs/before/");
      assert.equal(await page.getByText("The guide points to a removed page.").isVisible(), true);
      await page.goto(new URL("/checks/compare/after/partial/", page.url()).href);
      assert.equal(await page.getByText("At least one run has incomplete coverage.", { exact: false }).isVisible(), true);
      assert.equal(await page.getByRole("table", { name: "Finding comparison" }).count(), 0);
    },
  },
  {
    name: "print-book",
    path: "/book-handbook/",
    javaScript: false,
    expect: [
      { selector: ".book-cover h1", text: "Handbook" },
      { selector: ".book-contents-chapter", count: 2 },
      { selector: "section.book-chapter", count: 2 },
    ],
    async verify(page) {
      const origin = new URL(page.url()).origin;
      for (const [path, dir, chapters] of [["/book-handbook/", "ltr", 2], ["/book-daftar/", "rtl", 2]] as const) {
        await page.goto(`${origin}${path}`);
        await page.emulateMedia({ media: "print" });
        assert.equal(await page.evaluate(() => document.documentElement.dir), dir, `${path} direction`);
        const model = await page.evaluate(() => {
          const ids = [...document.querySelectorAll("[id]")].map((el) => el.id);
          const links = [...document.querySelectorAll("a[href^='#']")].map((a) => decodeURIComponent(a.getAttribute("href")!.slice(1)));
          const leaving = [...document.querySelectorAll("section.book-chapter a[href^='/']")].map((a) => a.getAttribute("href"));
          const edge = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
          const main = edge(".book");
          return {
            unique: new Set(ids).size === ids.length,
            dangling: links.filter((id) => !ids.includes(id)),
            leaving,
            chapters: document.querySelectorAll("section.book-chapter").length,
            coverStart: document.documentElement.dir === "rtl" ? main.right - edge(".book-cover-title").right : edge(".book-cover-title").left - main.left,
            contentsStart: document.documentElement.dir === "rtl" ? main.right - edge(".book-contents-title").right : edge(".book-contents-title").left - main.left,
          };
        });
        assert.equal(model.chapters, chapters, `${path} chapters`);
        assert.equal(model.unique, true, `${path} ids are unique`);
        assert.deepEqual(model.dangling, [], `${path} links stay inside the book`);
        assert.deepEqual(model.leaving, [], `${path} has no link to a page of the book`);
        assert.ok(model.coverStart < 4 && model.contentsStart < 4, `${path} cover and contents start at the ${dir === "rtl" ? "right" : "left"} edge`);
        const pdf = await page.pdf({ preferCSSPageSize: true });
        assert.match(pdf.subarray(0, 5).toString(), /^%PDF-/, `${path} prints to a PDF`);
        assert.ok((pdf.toString("latin1").match(/\/Type\s*\/Page(?![s\w])/g)?.length ?? 0) >= 4, `${path} has a cover, contents and chapters`);
      }
      await page.goto(`${origin}/handbook/install/`);
      const link = page.locator("a.page-tools-print");
      assert.equal(await link.count(), 1, "the page tools offer Print this section");
      assert.equal(await link.getAttribute("href"), "/book-handbook/");
      await page.goto(`${origin}/math/`);
      assert.equal(await page.locator("a.page-tools-print").count(), 0, "a page outside any book has no entry");
    },
  },
  {
    name: "theme-gallery-public",
    path: "/theme-gallery/",
    javaScript: false,
    expect: [
      { selector: "main table a[href]", count: 4 },
      { selector: "main pre code", text: "preset: harbor" },
    ],
  },
  {
    name: "check-report-trend",
    path: "/checks/",
    javaScript: false,
    expect: [{ selector: "[data-report-view=overview] .line-chart" }],
    async verify(page) {
      const chart = page.locator("figure").filter({ hasText: "HTML size (KiB)" });
      const table = chart.getByRole("table");
      await chart.locator("summary").focus();
      await page.keyboard.press("Enter");
      assert.equal(await table.getByRole("cell", { name: "35" }).isVisible(), true, "Enter reveals the metric value");
      assert.equal(await table.getByRole("cell", { name: "No value" }).isVisible(), true, "Missing measurements remain visible in the table");
      await page.keyboard.press("Enter");
      await page.emulateMedia({ media: "print" });
      assert.equal(await table.isVisible(), true, "The trend table prints from a closed disclosure");
    },
  },
  {
    name: "social-card-default",
    path: "/social-card/",
    javaScript: false,
    expect: [
      { selector: "meta[property='og:image'][content$='/assets/social/social-card.png']", visible: false },
      { selector: "meta[property='og:image:width'][content='1200']", visible: false },
      { selector: "meta[property='og:image:height'][content='630']", visible: false },
      { selector: "meta[name='twitter:card'][content='summary_large_image']", visible: false },
    ],
    async verify(page) {
      // The card is a real 1200 by 630 PNG that the installed theme's template and fonts drew.
      const image = await page.request.get(new URL("/assets/social/social-card.png", page.url()).href);
      assert.equal(image.ok(), true, "the share card is served");
      const bytes = await image.body();
      assert.equal(bytes.subarray(1, 4).toString("latin1"), "PNG");
      assert.equal(bytes.readUInt32BE(16), 1200, "the card is 1200 pixels wide");
      assert.equal(bytes.readUInt32BE(20), 630, "the card is 630 pixels tall");
      assert.ok(bytes.length > 8000, "the card has a title, a description and a footer drawn on it");
      // A page that names no template gets the theme's default card, not no card.
      const home = await page.request.get(new URL("/assets/social/index.png", page.url()).href);
      assert.equal(home.ok(), true, "a page that names no template still has a card");
    },
  },
  {
    name: "scorecard-reproduce",
    path: "/scorecard/",
    javaScript: false,
    expect: [
      { selector: "section.scorecard-report table.scorecard-report-table" },
      { selector: ".scorecard-report-table a[href*='/scorecard/reports/1.2.3-abcdef0/raw/lateen/axe.json']" },
      { selector: ".scorecard-report [data-measure='js']", text: "JavaScript" },
      { selector: "pre code", text: "node scorecard/run.ts" },
    ],
    async verify(page) {
      const table = page.getByRole("table", { name: /Every number links to its raw report/ });
      assert.equal(await table.isVisible(), true, "the results table is a visible table without script");
      assert.equal(await page.getByRole("heading", { name: "Where Lateen is behind" }).isVisible(), true);
    },
  },
  {
    name: "migration-landing",
    path: "/migration-landing/",
    javaScript: false,
    expect: [
      { selector: ".abbr", count: 1 },
      { selector: "span.icon[role=img][aria-label=Search]", count: 1 },
      { selector: "a.button.button-primary", text: "Get started" },
      { selector: ".bleed.bleed-both", count: 1 },
    ],
  },
];
