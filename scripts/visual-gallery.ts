// Writes the public before-and-after gallery pages (#1368) from two captures made by
// scripts/visual-capture.ts: a published release and the commit being deployed.
//
// The pages are plain Markdown tables of images, so they need no theme component and no script. The
// theme, width and direction filters are ordinary links, one page per combination. Images are
// converted to WebP at a capped width in Chromium and are written beside the pages; nothing here is
// ever committed (site/redesign.md and site/redesign/ are in .gitignore).
//
// Usage: node scripts/visual-gallery.ts --before <capture folder> --after <capture folder>
//          --commit <sha> --site <site source folder>
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { launchChromium } from "../visual/index.ts";
import type { CaptureIndex, CaptureRow } from "./visual-capture.ts";

/** The widest image the gallery publishes, in CSS pixels. Narrower shots are kept as they are. */
export const MAX_IMAGE_WIDTH = 800;

/** The pair on the share card: the home page, light, desktop. */
export const CARD_CASE = "default-home-light-desktop";

/** Each picture on the card, in pixels. The shot is cropped from its top edge to this size. */
export const CARD_IMAGE = { width: 520, height: 340 } as const;

/** The name of the template, `_templates/social/<name>.svg` in the site source. */
export const CARD_TEMPLATE = "redesign";

const THEMES = ["light", "dark"] as const;
const WIDTHS = ["mobile", "tablet", "desktop"] as const;
const DIRECTIONS = ["ltr", "rtl"] as const;

export interface View {
  readonly theme: (typeof THEMES)[number];
  readonly width: (typeof WIDTHS)[number];
  readonly dir: (typeof DIRECTIONS)[number];
}

/** The view the landing page shows. */
export const DEFAULT_VIEW: View = { theme: "light", width: "desktop", dir: "ltr" };

/** The slug of a view's page: `light-desktop-ltr`. */
export function slugOf(view: View): string {
  return `${view.theme}-${view.width}-${view.dir}`;
}

/** The site path of a view's page. The default view lives at `/redesign/`. */
export function pathOf(view: View): string {
  return slugOf(view) === slugOf(DEFAULT_VIEW) ? "/redesign/" : `/redesign/${slugOf(view)}/`;
}

export function allViews(): View[] {
  return THEMES.flatMap((theme) => WIDTHS.flatMap((width) => DIRECTIONS.map((dir) => ({ theme, width, dir }))));
}

/** One layout, as it looks in both captures, for one view. */
export interface GalleryRow {
  readonly name: string;
  readonly label: string;
  readonly path: string;
  readonly before?: string;
  readonly after?: string;
}

/** The layout name of a case: `default-list-paged` is "list paged". */
export function labelOf(name: string): string {
  return name.replace(/^default-/, "").replaceAll("-", " ");
}

function rowsFor(index: CaptureIndex, view: View): CaptureRow[] {
  return index.cases.filter((row) => row.theme === view.theme && row.width === view.width && row.dir === view.dir);
}

/** The rows of a view: every layout either capture shot, with the image each one made. */
export function galleryRows(before: CaptureIndex, after: CaptureIndex, view: View): GalleryRow[] {
  const old = new Map(rowsFor(before, view).map((row) => [row.name, row]));
  const now = new Map(rowsFor(after, view).map((row) => [row.name, row]));
  const names = [...new Set([...now.keys(), ...old.keys()])];
  return names.map((name) => {
    const row = now.get(name) ?? (old.get(name) as CaptureRow);
    const o = old.get(name);
    const n = now.get(name);
    return {
      name,
      label: labelOf(name),
      path: row.path,
      ...(o === undefined ? {} : { before: o.file.replace(/\.png$/, ".webp") }),
      ...(n === undefined ? {} : { after: n.file.replace(/\.png$/, ".webp") }),
    };
  });
}

export interface GalleryMeta {
  readonly before: CaptureIndex;
  readonly after: CaptureIndex;
  readonly commit: string;
}

function image(side: "before" | "after", file: string | undefined, alt: string, from: string): string {
  if (file === undefined) return side === "before" ? "Not in this release" : "Not captured";
  return `![${alt}](${from}img/${side}/${file})`;
}

function filterLinks(view: View): string {
  const mark = (label: string, current: boolean, target: View): string =>
    current ? `**${label}**` : `[${label}](${pathOf(target)})`;
  const group = (title: string, items: readonly string[], key: keyof View): string =>
    `${title}: ${items.map((item) => mark(item, view[key] === item, { ...view, [key]: item } as View)).join(" · ")}`;
  return [group("Theme", THEMES, "theme"), group("Width", WIDTHS, "width"), group("Direction", DIRECTIONS, "dir")].join("  \n");
}

/** The Markdown of one view's page. */
export function pageFor(meta: GalleryMeta, view: View): string {
  const landing = slugOf(view) === slugOf(DEFAULT_VIEW);
  const rows = galleryRows(meta.before, meta.after, view);
  const from = landing ? "" : "../";
  const captured = meta.after.capturedAt.slice(0, 10);
  const lines = [
    "---",
    "title: Redesign gallery",
    `description: Every Lateen layout, shot in ${meta.before.version} and on the deployed commit, side by side.`,
    "layout: doc",
    `permalink: ${pathOf(view)}`,
    `social: ${CARD_TEMPLATE}`,
    "---",
    "",
    `Every layout of the theme, shot with the same fixture and the same browser in release ${meta.before.version}`,
    `and on commit \`${meta.commit.slice(0, 7)}\`, captured ${captured}. The shots are generated by the deploy and are`,
    "not committed. [How the gates work](/visual-gates/).",
    "",
    filterLinks(view),
    "",
    `Showing ${view.theme}, ${view.width}, ${view.dir === "rtl" ? "right-to-left" : "left-to-right"}: ${rows.length} ${rows.length === 1 ? "layout" : "layouts"}.`,
    "",
  ];
  if (rows.length === 0) lines.push("No layout was shot in this view.", "");
  for (const row of rows) {
    lines.push(
      `## ${row.label}`,
      "",
      `Page \`${row.path}\``,
      "",
      `| ${meta.before.version} | ${meta.commit.slice(0, 7)} |`,
      "| --- | --- |",
      `| ${image("before", row.before, `${row.label}, ${meta.before.version}`, from)} | ${image("after", row.after, `${row.label}, now`, from)} |`,
      "",
    );
  }
  return lines.join("\n");
}

/** Every page of the gallery as `[path relative to the site folder, Markdown]`. */
export function galleryPages(meta: GalleryMeta): [string, string][] {
  return allViews().map((view) => {
    const path = pathOf(view);
    const file = path === "/redesign/" ? "redesign.md" : `${path.slice(1, -1)}.md`;
    return [file, pageFor(meta, view)];
  });
}

/**
 * The 1200 by 630 share card as an SVG template for the engine's social images: the page title is the `title`
 * slot, and the pair is the two pictures, given as base64 PNG. The engine draws it; the theme renders nothing.
 */
export function cardTemplate(beforePng: string, afterPng: string, beforeLabel: string, afterLabel: string): string {
  const { width, height } = CARD_IMAGE;
  const left = 60;
  const right = 1200 - 60 - width;
  const top = 200;
  const picture = (x: number, data: string): string =>
    `<image x="${x}" y="${top}" width="${width}" height="${height}" href="data:image/png;base64,${data}"/>` +
    `<rect x="${x}" y="${top}" width="${width}" height="${height}" fill="none" stroke="#9aa4b2" stroke-width="2"/>`;
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">',
    '<rect width="1200" height="630" fill="#101722"/>',
    '<text data-slot="title" x="60" y="110" data-width="1080" font-size="64" data-min-size="44" data-max-lines="2" fill="#ffffff">Title</text>',
    picture(left, beforePng),
    picture(right, afterPng),
    `<text x="${left}" y="${top + height + 56}" font-size="34" fill="#c9d1dc">${beforeLabel}</text>`,
    `<text x="${right}" y="${top + height + 56}" font-size="34" fill="#c9d1dc">${afterLabel}</text>`,
    "</svg>",
    "",
  ].join("\n");
}

/** Crops a PNG from its top edge to `width` by `height` in Chromium and returns it as base64. */
export async function cropToPng(file: string, width: number, height: number): Promise<string> {
  const browser = await launchChromium();
  try {
    const page = await browser.newPage();
    return await page.evaluate(
      async ({ data, w, h }) => {
        const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
        const scale = w / bitmap.width;
        const canvas = new OffscreenCanvas(w, h);
        canvas.getContext("2d")?.drawImage(bitmap, 0, 0, w, Math.round(bitmap.height * scale));
        const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: "image/png" })).arrayBuffer());
        let text = "";
        for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        return btoa(text);
      },
      { data: readFileSync(file).toString("base64"), w: width, h: height },
    );
  } finally {
    await browser.close();
  }
}

/** Converts PNG files to WebP in Chromium, no wider than `MAX_IMAGE_WIDTH`. */
export async function convertToWebp(files: readonly { from: string; to: string }[]): Promise<void> {
  const browser = await launchChromium();
  try {
    const page = await browser.newPage();
    for (const { from, to } of files) {
      const png = readFileSync(from).toString("base64");
      const webp = await page.evaluate(
        async ({ png: data, max }) => {
          const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
          const scale = Math.min(1, max / bitmap.width);
          const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
          canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          const blob = await canvas.convertToBlob({ type: "image/webp", quality: 0.8 });
          const bytes = new Uint8Array(await blob.arrayBuffer());
          let text = "";
          for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
          return btoa(text);
        },
        { png, max: MAX_IMAGE_WIDTH },
      );
      mkdirSync(join(to, ".."), { recursive: true });
      writeFileSync(to, Buffer.from(webp, "base64"));
    }
  } finally {
    await browser.close();
  }
}

export interface GalleryOptions {
  readonly before: string;
  readonly after: string;
  readonly commit: string;
  readonly site: string;
}

function readIndex(folder: string): CaptureIndex {
  return JSON.parse(readFileSync(join(folder, "index.json"), "utf8")) as CaptureIndex;
}

/** Writes the pages and the WebP images into the site source folder. */
export async function writeGallery(options: GalleryOptions): Promise<number> {
  const meta: GalleryMeta = { before: readIndex(options.before), after: readIndex(options.after), commit: options.commit };
  const site = resolve(options.site);
  rmSync(join(site, "redesign"), { recursive: true, force: true });
  rmSync(join(site, "redesign.md"), { force: true });
  rmSync(join(site, "_templates/social", `${CARD_TEMPLATE}.svg`), { force: true });
  const files: { from: string; to: string }[] = [];
  for (const [side, folder, index] of [["before", options.before, meta.before], ["after", options.after, meta.after]] as const) {
    for (const row of index.cases) {
      const from = join(folder, row.file);
      if (existsSync(from)) files.push({ from, to: join(site, "redesign/img", side, row.file.replace(/\.png$/, ".webp")) });
    }
  }
  await convertToWebp(files);
  const pair = [join(options.before, `${CARD_CASE}.png`), join(options.after, `${CARD_CASE}.png`)] as const;
  if (pair.every((file) => existsSync(file))) {
    const [b, a] = await Promise.all(pair.map((file) => cropToPng(file, CARD_IMAGE.width, CARD_IMAGE.height)));
    const folder = join(site, "_templates/social");
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, `${CARD_TEMPLATE}.svg`), cardTemplate(b as string, a as string, meta.before.version, meta.commit.slice(0, 7)));
  }
  for (const [file, markdown] of galleryPages(meta)) {
    mkdirSync(join(site, file, ".."), { recursive: true });
    writeFileSync(join(site, file), markdown);
  }
  return files.length;
}

function arg(name: string): string {
  const at = process.argv.indexOf(`--${name}`);
  const value = at === -1 ? undefined : process.argv[at + 1];
  if (value === undefined || value.startsWith("--")) throw new Error(`missing --${name}`);
  return value;
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const count = await writeGallery({ before: arg("before"), after: arg("after"), commit: arg("commit"), site: arg("site") });
  console.log(`wrote the redesign gallery: ${count} images`);
}
