import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { AxeBuilder } from "@axe-core/playwright";
import { chromium } from "playwright";
import { build, root, serve, tempDir } from "./integration-helpers.ts";

const cli = join(root, "node_modules/@velella/mizzen/bin/mizzen.js");
const names = ["Claude Code", "Claude Desktop", "Cursor", "VS Code"];
const ids = ["claude-code", "claude-desktop", "cursor", "vscode"];
const commands = ids.map((id) => `npx --no-install mizzen mcp "$(pwd)" --print-config ${id}`);
const guide = (title: string, directive: string) => `---\ntitle: ${title}\nlayout: doc\n---\n\n${directive}\n`;
const fixture = build("integration", process.env, {
  "mcp.md": guide("MCP", '::mcp-connect{id="local" url="javascript:alert(1)" path="/private" command="evil" token="secret"}'),
  "fa/mcp.md": guide("اتصال محلی", "::mcp-connect"),
  "plain.md": guide("Plain", "No MCP guide."),
});

test("the upstream MDX tabs require manual conversion", () => {
  const result = spawnSync(process.execPath, [cli, "import", "mdx", join(root, "fixtures/mcp-connect/upstream"), "--fail-on-manual"], { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.match(result.stdout, /no page was converted/);
  assert.match(result.stdout, /4 manual items, 4 errors/);
  assert.equal((result.stdout.match(/mdx\.component/g) ?? []).length, 4);
});

test("the rendered commands produce official read-only configuration for an absolute local folder", () => {
  const doc = fixture.document("/mcp/");
  const component = doc.querySelector(".mcp-connect")!;
  assert.deepEqual([...component.querySelectorAll("h3")].map((el) => el.textContent), names);
  const rendered = [...component.querySelectorAll("pre code")].map((el) => el.textContent?.trim());
  assert.deepEqual(rendered, commands);
  assert.doesNotMatch(component.outerHTML, /javascript:|\/private|evil|secret|--allow-edits/);
  assert.equal(component.querySelector("[role=tablist]")?.hasAttribute("hidden"), true);
  const project = join(realpathSync(tempDir("lateen-mcp-")), "docs with spaces فارسی");
  mkdirSync(project);
  writeFileSync(join(project, "package.json"), '{"private":true}');
  symlinkSync(join(root, "node_modules"), join(project, "node_modules"), "dir");
  for (const [index, command] of commands.entries()) {
    // Use the repository's installed CLI to execute the exact shell command from the page.
    const config = JSON.parse(execFileSync("sh", ["-c", command], {
      cwd: project, encoding: "utf8", env: { ...process.env, PATH: `${join(root, "node_modules/.bin")}:${process.env.PATH}` },
    }));
    const key = index === 3 ? "servers" : "mcpServers";
    assert.deepEqual(config, { [key]: { mizzen: { command: "npx", args: ["-y", "@velella/mizzen", "mcp", project] } } });
  }
  assert.match(fixture.html("/mcp/"), /components\/code-tabs\/client\.js/);
  assert.doesNotMatch(fixture.html("/plain/"), /components\/(?:mcp-connect|code-tabs)\/client\.js/);
  const styles = (path: string) => [...fixture.document(path).querySelectorAll('link[rel="stylesheet"]')]
    .map((link) => fixture.file(link.getAttribute("href")!.slice(1))).join("\n");
  assert.match(styles("/mcp/"), /\.mcp-connect/);
  assert.doesNotMatch(styles("/plain/"), /\.mcp-connect/);
});

test("MCP guide works without script, and with keyboard, clipboard, print and RTL at 320px", async (t) => {
  const browser = await chromium.launch().catch(() => undefined);
  if (!browser) return t.skip("Chromium is not installed");
  try {
    const server = await serve(fixture.out);
    const baseline = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 320, height: 800 } });
    await baseline.goto(new URL("/mcp/", server.url).href);
    assert.equal(await baseline.locator(".mcp-connect [role=tablist]").isVisible(), false);
    for (const panel of await baseline.locator(".mcp-connect .code-tabs-panel").all()) assert.equal(await panel.isVisible(), true);
    await baseline.close();

    const context = await browser.newContext({ viewport: { width: 320, height: 800 }, forcedColors: "active", reducedMotion: "reduce", permissions: ["clipboard-read", "clipboard-write"] });
    const page = await context.newPage();
    await page.goto(new URL("/fa/mcp/", server.url).href);
    await page.locator(".mcp-connect [data-enhanced]").waitFor();
    const tabs = page.locator(".mcp-connect [role=tab]");
    await tabs.last().click();
    assert.equal(await tabs.last().getAttribute("aria-selected"), "true");
    await tabs.first().focus();
    await page.keyboard.press("ArrowLeft");
    assert.equal(await tabs.nth(1).getAttribute("aria-selected"), "true");
    const code = page.locator(".mcp-connect .code-tabs-panel:visible pre");
    assert.equal(await code.evaluate((el) => getComputedStyle(el).direction), "ltr");
    const copy = page.locator(".mcp-connect .code-tabs-panel:visible .code-copy");
    await copy.click();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), commands[1]);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    await page.emulateMedia({ forcedColors: "none" });
    const axe = await new AxeBuilder({ page }).include(".mcp-connect").analyze();
    assert.deepEqual(axe.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })), []);
    await page.emulateMedia({ media: "print" });
    for (const panel of await page.locator(".mcp-connect .code-tabs-panel").all()) assert.equal(await panel.isVisible(), true);
    await context.close();
  } finally {
    await browser.close();
  }
});
