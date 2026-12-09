import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { before, test } from "node:test";
import { AxeBuilder } from "@axe-core/playwright";
import { chromium } from "playwright";
import { t } from "../i18n/index.ts";
import { build, root, serve, type BuiltSite } from "./integration-helpers.ts";

const sha = (text: string) => createHash("sha256").update(text).digest("hex");
const unselected = "NOT_SELECTED";
const privateText = "PRIVATE_SECTION";
const selected = `<img src=x onerror="alert(1)">\n${"سلام-Node.js-".repeat(90)}`;
const args = `lines="6-7" sha256=${sha(selected)}`;
const fixture = (options: string, text = selected) => [
  "---", "title: Source selection", "layout: doc", "lang: fa", "---",
  "", unselected, "", `:::source-to-agent-demo${options}`, "```text", text, "```", ":::",
  "",
].join("\n");
let site: BuiltSite;

before(() => {
  site = build("inline-directives", process.env, {
    "source-to-agent-demo.md": readFileSync(join(root, "site/source-to-agent-demo.md"), "utf8"),
    "index.md": "---\ntitle: Home\n---\n\nAn unrelated page.",
    "fa/selection.md": fixture(`{${args} href="javascript:alert(1)" reasoning="INTERNAL_REASONING"}`),
    "missing.md": fixture(""),
    "stale.md": fixture(`{${args}}`, "changed\nselection"),
    "bad-range.md": fixture(`{lines="6-99999999" sha256=${sha(selected)}}`),
    "bad-digest.md": fixture('{lines="6-7" sha256=unknown}'),
    "restricted.md": `${fixture(`{${args}}`)}\n:::private\n${privateText}\n:::\n`,
  });
});

const code = (doc: Document, section: string) => doc.querySelector(`[aria-labelledby="source-to-agent-demo-${section}"] code`);

test("the shipped demo uses the byte-pinned span from Mizzen's public Markdown twin", () => {
  const path = "/source-to-agent-demo/";
  const twin = site.file("source-to-agent-demo/index.md");
  const span = twin.split("\n")[5]!;
  assert.equal(span, "npm install @velella/lateen");
  assert.match(twin, new RegExp(sha(span)));
  const doc = site.document(path);
  assert.equal(code(doc, "source")?.textContent, span);
  assert.equal(code(doc, "prompt")?.textContent, `${t("en", "source_agent_instruction")}\n\n${span}`);
  assert.equal(code(doc, "preview")?.textContent, `+ # Requires Node.js 24 or later.\n  ${span}`);
  assert.ok(doc.querySelector('a[href="#source-to-agent-demo"]'));
  assert.ok(doc.querySelector('main a[href="/source-to-agent-demo/index.md"]'));
  assert.doesNotMatch(site.html(path) + site.html("/"), /islands\/components\/source-to-agent-demo/);
  const styles = (route: string) => [...site.document(route).querySelectorAll('link[rel="stylesheet"]')]
    .map((link) => site.file(link.getAttribute("href")!.slice(1))).join("\n");
  assert.match(styles(path), /\.source-agent-code/);
  assert.doesNotMatch(styles("/"), /\.source-agent-code/);
});

test("unknown, missing, stale, and out-of-range selections fail closed", () => {
  for (const path of ["/missing/", "/stale/", "/bad-range/", "/bad-digest/", "/restricted/"]) {
    const doc = site.document(path);
    assert.match(doc.querySelector("main")?.textContent ?? "", /گزیده در دسترس نیست/);
    assert.equal(doc.querySelector(".source-to-agent-demo"), null);
  }
});

test("selection is literal, with no surrounding or private text, executable markup, or actions", () => {
  const path = "/fa/selection/";
  const doc = site.document(path);
  const demo = doc.querySelector(".source-to-agent-demo")!;
  assert.equal(doc.documentElement.dir, "rtl");
  assert.equal(code(doc, "source")?.textContent, selected);
  assert.equal(code(doc, "prompt")?.textContent, `${t("fa", "source_agent_instruction")}\n\n${selected}`);
  assert.equal(demo.querySelector("img, [onerror], form, button, script, a[href^='javascript:']"), null);
  assert.ok(site.file("fa/selection/index.md").includes(unselected));
  assert.doesNotMatch(demo.outerHTML, /NOT_SELECTED|PRIVATE_SECTION|INTERNAL_REASONING/);
  assert.ok(!site.document("/restricted/").querySelector("main")?.textContent?.includes(privateText));
});

test("RTL demo wraps at 400% equivalent and retains print and keyboard navigation without JS", {
  skip: !existsSync(chromium.executablePath()),
}, async () => {
  const browser = await chromium.launch();
  try {
    const server = await serve(site.out);
    const page = await browser.newPage({ viewport: { width: 320, height: 800 }, javaScriptEnabled: false, forcedColors: "active", reducedMotion: "reduce" });
    await page.goto(`${server.url}/fa/selection/`);
    const demo = page.locator(".source-to-agent-demo");
    assert.equal(await demo.locator("pre").count(), 3);
    for (const pre of await demo.locator("pre").all()) {
      assert.ok(await pre.evaluate((element) => element.scrollWidth <= element.clientWidth));
    }
    const link = demo.locator('a[href="#source-to-agent-demo"]');
    await link.focus();
    await link.press("Enter");
    assert.equal(new URL(page.url()).hash, "#source-to-agent-demo");
    await page.emulateMedia({ media: "print" });
    assert.ok(await demo.locator('section[aria-labelledby="source-to-agent-demo-preview"] pre').isVisible());

    const context = await browser.newContext();
    const audited = await context.newPage();
    await audited.goto(`${server.url}/fa/selection/`);
    const enhanced = audited.locator(".source-to-agent-demo");
    await enhanced.locator(".code-copy").first().waitFor();
    assert.equal(await enhanced.locator(".code-frame .code-frame").count(), 0);
    const result = await new AxeBuilder({ page: audited }).include(".source-to-agent-demo").analyze();
    assert.deepEqual(result.violations.map(({ id }) => id), []);
  } finally {
    await browser.close();
  }
});
