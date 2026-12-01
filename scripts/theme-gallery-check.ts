// Public acceptance scenario `theme-gallery-public`. With --out it tests the exact Pages artifact before upload.
// With --url it repeats the scenario on the public deployment.
// Usage: node scripts/theme-gallery-check.ts (--out <built-site> | --url <site url>) [--seed <n>]
//
// It opens `/themes/` with scripting off, checks that every cell is a plain link and every preset's snippet is a
// valid option set, then follows three cells chosen at random (the choice is printed, and `--seed` repeats it),
// and checks that each opens in its own direction, is marked `noindex`, and that every image of the page loads.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { chromium } from "playwright";
import { parse } from "yaml";
import { startServer } from "../visual/index.ts";
import { galleryData, snippetProblems } from "./theme-gallery-data.ts";
import { withCleanup } from "./runner-cleanup.ts";

const flags = process.argv.slice(2);
const arg = (name: string): string | undefined => (flags.includes(name) ? flags[flags.indexOf(name) + 1] : undefined);

/** A small seeded generator, so a failing pick can be repeated. */
function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

await withCleanup(async (cleanup) => {
  const data = galleryData();
  const published = arg("--url");
  let origin = published === undefined ? "" : published.replace(/\/$/, "");
  if (published === undefined) {
    const out = arg("--out");
    assert.ok(out !== undefined, "pass --out <built-site> or --url <site url>");
    const server = await startServer(resolve(out), "/lateen");
    cleanup.add(() => server.close());
    origin = `${server.url}/lateen`;
  }
  // The page links to the deployed address; a local run opens the same paths on its own server.
  const base = new URL(`${origin}/`).pathname.replace(/\/$/, "");
  const browser = await chromium.launch();
  cleanup.add(() => browser.close());
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();

  const response = await page.goto(`${origin}/themes/`);
  assert.ok(response?.ok(), `${origin}/themes/ did not load`);

  // The list works without scripting: every cell is a plain link, and every preset has a jump link.
  const hrefs = await page.locator("main a[href]").evaluateAll((links) => links.map((link) => (link as HTMLAnchorElement).pathname));
  const cells = data.presets.flatMap((preset) => preset.cells);
  for (const cell of cells) {
    const wanted = `${base}${cell.url}`;
    assert.ok(hrefs.includes(wanted), `the gallery page has no link to ${wanted}`);
  }
  for (const preset of data.presets) assert.ok((await page.locator(`a[href="#${preset.name}"]`).count()) > 0, `no jump link to ${preset.name}`);

  // Each snippet on the page is valid against the options schema and resolves to its own preset.
  const snippets = await page.locator("main pre code").allInnerTexts();
  for (const preset of data.presets) {
    const text = snippets.find((snippet) => (parse(snippet) as { theme?: { options?: { preset?: string } } })?.theme?.options?.preset === preset.name);
    assert.ok(text !== undefined, `no snippet for ${preset.name}`);
    assert.deepEqual(snippetProblems(text, preset.name), [], `the snippet of ${preset.name} is invalid`);
  }

  // Every image on the page loads and is an image.
  const images = await page.locator("main img").evaluateAll((list) => list.map((img) => new URL((img as HTMLImageElement).src).pathname));
  assert.equal(images.length, data.presets.length * 2, "each preset shows a light and a dark image");
  for (const path of images) {
    const src = `${new URL(origin).origin}${path}`;
    const image = await context.request.get(src);
    assert.ok(image.ok(), `${src} did not load`);
    assert.match(image.headers()["content-type"] ?? "", /^image\//, src);
    assert.ok((await image.body()).byteLength > 1000, `${src} is empty`);
  }

  // Three random cells open in their own direction, are not indexed, and have their four images.
  const seed = Number(arg("--seed") ?? Date.now() % 100000);
  const next = random(seed);
  const picked = new Set<string>();
  while (picked.size < 3) picked.add((cells[Math.floor(next() * cells.length)] as (typeof cells)[number]).id);
  console.log(`theme-gallery-public: seed ${seed}, cells ${[...picked].join(", ")}`);
  for (const id of picked) {
    const cell = cells.find((item) => item.id === id)!;
    const opened = await page.goto(`${origin}${cell.url}`);
    assert.ok(opened?.ok(), `${cell.url} did not load`);
    assert.equal(await page.locator("html").getAttribute("dir"), cell.direction, `${cell.url} has the wrong direction`);
    assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"), "noindex", `${cell.url} is not marked noindex`);
    for (const path of Object.values(cell.images)) {
      const image = await context.request.get(`${origin}/${path}`);
      assert.ok(image.ok(), `${path} did not load`);
    }
  }
  console.log(`theme-gallery-public ok: ${cells.length} cells, ${images.length} images, ${picked.size} cells followed`);
});

