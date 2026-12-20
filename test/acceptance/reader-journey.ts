import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AxeBuilder } from "@axe-core/playwright";
import type { Browser, Locator, Page } from "playwright";
import { startServer } from "../../visual/index.ts";
import type { CaseResult } from "./ledger.ts";

export const READER_JOURNEY_CASE = "reader-journey-demo";

interface JourneyFixture {
  version: number;
  route: string;
  query: string;
  answer: string;
  source: string;
  agent: string;
  selection: string;
  steps: string[];
  unavailable: string[];
  literalSelection: string;
}

export function readerJourneyFixture(root: string): JourneyFixture {
  return JSON.parse(readFileSync(join(root, "docs/spec/reader-journey-demo/fixtures.json"), "utf8")) as JourneyFixture;
}

const modes = ["mouse", "keyboard", "mobile", "no-js"] as const;
const base = "/lateen";

async function open(link: Locator, keyboard: boolean): Promise<void> {
  if (keyboard) {
    await link.focus();
    await link.press("Enter");
  } else {
    await link.click();
  }
}

async function copy(page: Page, code: Locator, expected: string, keyboard: boolean): Promise<void> {
  assert.equal(await code.textContent(), expected);
  const button = code.locator("xpath=ancestor::*[contains(concat(' ', normalize-space(@class), ' '), ' code-frame ')][1]").locator(".code-copy");
  await open(button, keyboard);
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), expected);
}

/** Use real docs built by the clean project's installed theme and engine, including its search index. */
export async function runReaderJourney(browser: Browser, root: string, project: string, artifacts: string): Promise<CaseResult> {
  const fixture = readerJourneyFixture(root);
  const source = join(project, "reader-journey-site");
  const out = join(project, "reader-journey-dist");
  const edgeSource = join(project, "reader-journey-edge-site");
  const edgeOut = join(project, "reader-journey-edge-dist");
  const build = (input: string, output: string) => execFileSync(join(project, "node_modules/.bin/mizzen"), ["build", input, "--theme", join(project, "node_modules/@velella/lateen"), "--out", output], { cwd: project, encoding: "utf8", timeout: 180_000 });
  try {
    cpSync(join(root, "site"), source, { recursive: true, filter: (path) => !path.includes("/.mizzen") });
    mkdirSync(edgeSource, { recursive: true });
    writeFileSync(join(edgeSource, "mizzen.yml"), "title: Reader journey fixtures\nlang: en\nurl: https://example.com\nbase: /lateen\n");
    const guide = readFileSync(join(source, "reader-journey-demo.md"), "utf8");
    writeFileSync(join(edgeSource, "reader-journey-rtl.md"), guide.replace("permalink: /reader-journey-demo/", "permalink: /reader-journey-rtl/\nlang: fa"));
    const agent = readFileSync(join(source, "source-to-agent-demo.md"), "utf8");
    for (const [name, body] of [
      ["missing", agent.replace(/\{lines=.*\}/, "")],
      ["stale", agent.replace(fixture.selection, "changed source")],
      ["unknown", agent.replace(/sha256=[a-f0-9]+/, "sha256=unknown")],
    ] as const) {
      writeFileSync(join(edgeSource, `journey-${name}.md`), body.replace(fixture.agent, `/journey-${name}/`));
    }
    const literal = fixture.literalSelection;
    const digest = createHash("sha256").update(literal).digest("hex");
    writeFileSync(join(edgeSource, "journey-literal.md"), agent.replace(fixture.agent, "/journey-literal/")
      .replace(fixture.selection, literal).replace(/sha256=[a-f0-9]+/, `sha256=${digest} href="javascript:alert(1)"`));
    build(source, out);
    build(edgeSource, edgeOut);
    mkdirSync(artifacts, { recursive: true });
    const server = await startServer(out, base);
    const url = (route: string) => `${server.url}${base}${route}`;
    try {
      for (const mode of modes) {
        const keyboard = mode === "keyboard" || mode === "no-js";
        const js = mode !== "no-js";
        const viewport = { width: mode === "mobile" ? 390 : mode === "no-js" ? 320 : 1440, height: 900 };
        const context = await browser.newContext({
          viewport, javaScriptEnabled: js, reducedMotion: "reduce", colorScheme: "dark",
          permissions: ["clipboard-read", "clipboard-write"],
          ...(mode === "mouse" ? { recordVideo: { dir: artifacts, size: { width: 960, height: 600 } } } : {}),
          ...(mode === "mobile" ? { isMobile: true, hasTouch: true } : {}),
          ...(mode === "no-js" ? { forcedColors: "active" as const } : {}),
        });
        const page = await context.newPage();
        const video = page.video();
        // Give the recorded walkthrough a readable pace without delaying the other checks.
        const holdFrame = async () => { if (video !== null) await page.waitForTimeout(1200); };
        try {
          assert.ok((await page.goto(url("/")))?.ok());
          await holdFrame();
          await open(page.getByRole("link", { name: "Try the reader journey" }), keyboard);
          await page.waitForURL(url(fixture.route));
          assert.equal(await page.locator("[data-steps] .step-number").count(), fixture.steps.length);
          for (const step of fixture.steps) assert.ok(await page.locator("[data-steps]").getByText(step, { exact: true }).isVisible());
          if (mode === "mouse" || mode === "mobile") {
            await page.evaluate(() => document.fonts.ready);
            await page.screenshot({ path: join(artifacts, `${mode === "mouse" ? "desktop" : "mobile"}.png`), fullPage: true, animations: "disabled" });
          }
          await holdFrame();
          if (js) {
            await open(page.getByRole("link", { name: "Search the docs" }), keyboard);
            await page.waitForURL(/\/search\/\?q=/);
            assert.equal(await page.locator("[data-search-page] [data-search-input]").inputValue(), fixture.query);
            const result = page.locator(`[data-search-page] [data-search-results] a[href="${base}${fixture.answer}"]`).first();
            await result.waitFor();
            await holdFrame();
            await open(result, keyboard);
          } else {
            await open(page.getByRole("link", { name: "documentation index" }), keyboard);
            assert.match(await page.locator("body").innerText(), /Install and quickstart/);
            await page.goBack();
            await open(page.getByRole("link", { name: "browse directly to the install guide" }), keyboard);
          }
          await page.waitForURL(url(fixture.answer));
          assert.ok(await page.getByRole("heading", { level: 1, name: "Install and quickstart" }).isVisible());
          await holdFrame();
          await page.goBack();
          if (js) await page.goBack();
          await page.waitForURL(url(fixture.route));
          const code = page.locator("[data-steps] pre code");
          if (js) await copy(page, code, fixture.selection, keyboard);
          else assert.equal(await code.textContent(), fixture.selection);
          await holdFrame();
          // The acceptance server serves Markdown as a download; the bytes are the published twin.
          const [download] = await Promise.all([
            page.waitForEvent("download"),
            open(page.getByRole("link", { name: "Open Markdown source" }), keyboard),
          ]);
          assert.equal(download.url(), url(fixture.source));
          assert.ok(readFileSync(await download.path(), "utf8").includes(fixture.selection));
          await open(page.getByRole("link", { name: "Review the prompt" }), keyboard);
          await page.waitForURL(url(fixture.agent));
          const prompt = page.locator('[aria-labelledby="source-to-agent-demo-prompt"] code');
          const expected = `Propose a comment above the selected shell command stating that it requires Node.js 24 or later. Show the proposed edit only; do not apply it.\n\n${fixture.selection}`;
          if (js) await copy(page, prompt, expected, keyboard);
          else assert.equal(await prompt.textContent(), expected);
          assert.ok(await page.locator('[aria-labelledby="source-to-agent-demo-preview"] code').isVisible());
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${mode}: reflow`);
          if (mode === "mouse") {
            await page.screenshot({ path: join(artifacts, "agent.png"), fullPage: true, animations: "disabled" });
          }
          await holdFrame();
          if (mode === "no-js") {
            await page.goto(url(fixture.route));
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
            await page.emulateMedia({ media: "print" });
            assert.ok(await page.getByRole("link", { name: "Review the prompt" }).isVisible());
          }
        } finally {
          await context.close();
          if (video !== null) renameSync(await video.path(), join(artifacts, "journey.webm"));
        }
      }
      const edgeServer = await startServer(edgeOut, base);
      const edgeContext = await browser.newContext({ viewport: { width: 320, height: 800 }, reducedMotion: "reduce" });
      const page = await edgeContext.newPage();
      try {
        await page.goto(`${edgeServer.url}${base}/reader-journey-rtl/`);
        assert.equal(await page.locator("html").getAttribute("dir"), "rtl");
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        const audit = await new AxeBuilder({ page }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
        assert.deepEqual(audit.violations.map(({ id }) => id), []);
        for (const name of fixture.unavailable) {
          await page.goto(`${edgeServer.url}${base}/journey-${name}/`);
          assert.equal(await page.locator(".source-to-agent-demo").count(), 0);
          assert.ok(await page.getByText("This selection is unavailable.", { exact: false }).isVisible());
        }
        await page.goto(`${edgeServer.url}${base}/journey-literal/`);
        const demo = page.locator(".source-to-agent-demo");
        assert.equal(await demo.locator('[aria-labelledby="source-to-agent-demo-source"] code').textContent(), literal);
        assert.equal(await demo.locator('img, [onerror], a[href^="javascript:"]').count(), 0);
        await page.goto(url("/"));
        assert.equal(await page.locator('[data-steps]').count(), 0);
      } finally {
        await edgeContext.close();
        await edgeServer.close();
      }
    } finally {
      await server.close();
    }
    return { name: READER_JOURNEY_CASE, ok: true };
  } catch (error) {
    return { name: READER_JOURNEY_CASE, ok: false, error: String(error) };
  }
}
