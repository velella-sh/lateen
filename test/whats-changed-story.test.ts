import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { before, test } from "node:test";
import { AxeBuilder } from "@axe-core/playwright";
import { Ajv2020 } from "ajv/dist/2020.js";
import { chromium } from "playwright";
import { all, build, root, serve, type BuiltSite } from "./integration-helpers.ts";

const fixture = JSON.parse(readFileSync(join(root, "site/_data/site-diff.json"), "utf8"));
const mizzen = join(root, "node_modules/@velella/mizzen");
const schema = JSON.parse(readFileSync(join(mizzen, "schema/site-diff.schema.json"), "utf8"));
const validate = new Ajv2020().compile(schema);
const page = (options = "", lang = "en") => `---\ntitle: Build changes\nlayout: doc\nlang: ${lang}\n---\n\n::whats-changed-story${options}\n`;
const head = fixture.head.hash as string;
const baseline = fixture.base.hash as string;
const long = `/${"path".repeat(180)}/`;
let site: BuiltSite;

before(() => {
  const unsafe = structuredClone(fixture);
  unsafe.pages.added = [
    { title: '<img src=x onerror="alert(1)">', url: "//outside.example/" },
    { title: "Backslash", url: "/\\outside.example/" },
    { title: "Control character", url: "/\t/outside.example/" },
    { title: "Long path", url: long },
  ];
  const empty = { ...fixture, pages: { added: [], removed: [], moved: [], changed: [] } };
  const files = {
    "_data/site-diff.json": JSON.stringify(fixture),
    "_data/unsafe.json": JSON.stringify(unsafe),
    "_data/empty.json": JSON.stringify(empty),
    "_data/unknown.json": JSON.stringify({ ...fixture, schemaVersion: 2 }),
    "_data/malformed.json": JSON.stringify({ ...fixture, pages: { ...fixture.pages, moved: [{}] } }),
    "index.md": "---\ntitle: Home\n---\n\nAn unrelated page.",
    "whats-changed.md": page("{local=true}"),
    "fa/unsafe.md": page("{from=unsafe}", "fa"),
    "empty.md": page("{from=empty}"),
    "unknown.md": page("{from=unknown}"),
    "malformed.md": page("{from=malformed}"),
    "missing.md": page("{from=missing}"),
  };
  site = build("inline-directives", process.env, files);
});

test("the example conforms to Mizzen's shipped schema", () => {
  assert.ok(validate(fixture), JSON.stringify(validate.errors));
});

test("reads a genuine comparison of public build outputs", () => {
  const md = (title: string, permalink: string, body = title) => `---\ntitle: ${title}\npermalink: ${permalink}\n---\n${body}`;
  const base = build("inline-directives", process.env, {
    "changed.md": md("Changed", "/changed/", "Before"), "move.md": md("Moved", "/old/"), "removed.md": md("Removed", "/gone/"),
  });
  const current = build("inline-directives", process.env, {
    "changed.md": md("Changed", "/changed/", "After"), "move.md": md("Moved", "/new/"), "added.md": md("Added", "/added/"),
  });
  const diff = execFileSync(process.execPath, [join(mizzen, "bin/mizzen.js"), "diff", base.out, current.out, "--format", "json"], { encoding: "utf8" });
  assert.ok(validate(JSON.parse(diff)), JSON.stringify(validate.errors));
  const report = build("inline-directives", process.env, { "_data/site-diff.json": diff, "whats-changed.md": page() });
  const doc = report.document("/whats-changed/");
  const changes = all(doc, ".whats-changed-story section").map((section) => section.textContent);
  assert.match(changes[0] ?? "", /Added.*\/added\//s);
  assert.match(changes[1] ?? "", /Removed.*\/gone\//s);
  assert.match(changes[2] ?? "", /Moved.*\/old\/.*\/new\//s);
  assert.match(changes[3] ?? "", /Modified.*\/changed\//s);
});

test("renders native navigation and drops unsafe links without interpreting titles as HTML", () => {
  const report = site.document("/whats-changed/");
  const links = all(report, ".whats-changed-story > p a");
  assert.equal(links.length, 4);
  for (const link of links) assert.ok(report.getElementById(link.getAttribute("href")!.slice(1)));
  assert.equal(report.querySelector("#whats-changed-story-removed + ul a"), null);
  assert.match(site.html("/whats-changed/"), /islands\/components\/whats-changed-story\//);
  assert.doesNotMatch(site.html("/"), /islands\/components\/whats-changed-story\//);

  const rtl = site.document("/fa/unsafe/");
  assert.equal(rtl.documentElement.dir, "rtl");
  const list = rtl.querySelector("#whats-changed-story-added + ul")!;
  assert.match(list.textContent ?? "", /<img src=x onerror=/);
  assert.equal(list.querySelector("img"), null);
  assert.deepEqual(all(list, "a").map((link) => link.getAttribute("href")), [long]);
  assert.equal(all(list, 'code bdi[dir="ltr"]').length, 4);
});

test("distinguishes empty comparisons from absent, malformed, or unsupported reports", () => {
  assert.match(site.html("/empty/"), /No pages changed between these builds/);
  for (const path of ["/missing/", "/malformed/", "/unknown/"]) {
    assert.match(site.html(path), /This build comparison is unavailable/);
    assert.doesNotMatch(site.html(path), /data-visit-head|No pages changed/);
  }
});

test("reflows without JS and only highlights visits with a matching local baseline", {
  skip: !existsSync(chromium.executablePath()),
}, async () => {
  const browser = await chromium.launch();
  try {
    const server = await serve(site.out);
    const noJs = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 320, height: 800 }, forcedColors: "active", reducedMotion: "reduce" });
    await noJs.goto(`${server.url}/fa/unsafe/`);
    const report = noJs.locator(".whats-changed-story");
    assert.ok(await report.evaluate((el) => el.scrollWidth <= el.clientWidth));
    const summary = report.locator("p a").first();
    await summary.press("Enter");
    assert.match(noJs.url(), /#whats-changed-story-added$/);

    const context = await browser.newContext();
    const reader = await context.newPage();
    await reader.goto(`${server.url}/fa/unsafe/`);
    assert.deepEqual((await new AxeBuilder({ page: reader }).include(".whats-changed-story").analyze()).violations, []);
    const key = "lateen:whats-changed:";
    const url = `${server.url}/whats-changed/`;
    await reader.goto(url);
    const note = reader.locator("[data-visit-note]");
    assert.ok(await note.isHidden());
    assert.equal(await reader.evaluate((key) => localStorage.getItem(key), key), head);
    await reader.evaluate(({ key, baseline }) => localStorage.setItem(key, baseline), { key, baseline });
    await reader.reload();
    await note.waitFor({ state: "visible" });
    assert.equal(reader.url(), url);
    await reader.emulateMedia({ media: "print" });
    assert.ok(await note.isHidden());
    assert.ok(await reader.locator("#whats-changed-story-added").isVisible());
    await reader.emulateMedia({ media: "screen" });
    await reader.evaluate((key) => localStorage.setItem(key, "stale"), key);
    await reader.reload();
    assert.ok(await note.isHidden());
  } finally {
    await browser.close();
  }
});
