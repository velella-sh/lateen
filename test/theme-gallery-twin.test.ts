// The gallery page is read by agents through its Markdown twin and `llms.txt`, so both must list the same cells
// as the data, and no other page may carry any of the gallery's bytes.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { galleryData } from "../scripts/theme-gallery-data.ts";
import { root, tempDir } from "./integration-helpers.ts";

const out = tempDir("lateen-gallery-twin-");
execFileSync(join(root, "node_modules/.bin/mizzen"), ["build", "site", "--theme", ".", "--out", out], { cwd: root, stdio: "pipe" });

test("the Markdown twin lists every cell address and snippet, and llms.txt lists the page", () => {
  const twin = readFileSync(join(out, "themes/index.md"), "utf8");
  const data = galleryData();
  for (const preset of data.presets) {
    for (const cell of preset.cells) assert.ok(twin.includes(cell.url), `the twin is missing ${cell.url}`);
    assert.ok(twin.includes(preset.snippet.trimEnd()), `the twin is missing the snippet of ${preset.name}`);
    assert.ok(twin.includes(preset.description), `the twin is missing the description of ${preset.name}`);
  }
  assert.equal(twin.match(/\]\(https:\/\/velella\.sh\/lateen\/themes\/[a-z]+\/(?:fa\/)?(?:doc\/|api\/|record\/tide-gauge\/)?\)/g)?.length, 72);
  assert.match(readFileSync(join(out, "llms.txt"), "utf8"), /\[Theme gallery\]\(https:\/\/velella\.sh\/lateen\/themes\/index\.md\)/);
});

test("the list works without script: the page has plain links and no gallery script", () => {
  const html = readFileSync(join(out, "themes/index.html"), "utf8");
  assert.equal(html.match(/href="https:\/\/velella\.sh\/lateen\/themes\/[^"]+"/g)?.length, 72);
  assert.doesNotMatch(html, /<script[^>]+src="[^"]*gallery/i, "the page loads no script of its own");
});

test("the site build alone carries no gallery cell, and no other page points at its images", () => {
  assert.ok(!existsSync(join(out, "themes/harbor")), "cells come from the gallery build, not the site build");
  const pages = readdirSync(out, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".html") && file !== "themes/index.html");
  assert.ok(pages.length > 20);
  for (const page of pages) assert.ok(!readFileSync(join(out, page), "utf8").includes("shot-light.jpg"), `${page} loads a gallery image`);
});

test.after(() => rmSync(out, { recursive: true, force: true }));
