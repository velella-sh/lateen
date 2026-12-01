// Shoots the images the README and the home page show, from the redesigned `lateen` preset of the theme gallery:
// a hero pair of the doc layout, one right-to-left page, the page tools menu open, one API page (each in light and
// dark), and a short clip that opens the menu and then switches the page to right to left. It uses the browser, flags
// and page contract of the visual gate, so a rerun on the same runner gives the same bytes. The clip is a GIF
// written by this file; nothing here is a package dependency.
//
// The images are committed, and only the pinned CI runner may write them (see docs/design/visual-gates.md):
// run the `record-baselines` workflow to refresh them. `--check` shoots again and fails when a committed image differs.
//
// Setup: npm ci && npx playwright install chromium
// Usage: node scripts/readme-assets.ts [--write | --check] [--out <dir>]
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Browser, Page } from "playwright";
import { launchChromium, newVisualContext, settle, startServer, type Theme } from "../visual/index.ts";
import { buildGallery, root } from "./build-theme-gallery.ts";
import { withCleanup } from "./runner-cleanup.ts";

/** Where the committed images live. */
export const ASSET_DIR = join(root, ".github/assets/readme");

/** The preset the README shows: Lateen's own look, with no overrides. */
export const PRESET = "lateen";
const BASE = "/lateen";

/** The first screen of every image, in CSS pixels. */
export const SIZE = { width: 1280, height: 800 } as const;
export const JPEG_QUALITY = 82;

/** The largest a still may be, and the limits of the clip. */
export const MAX_IMAGE_BYTES = 200 * 1024;
export const MAX_CLIP_BYTES = 1024 * 1024;
export const MAX_CLIP_SECONDS = 8;

/** The clip is half the size of a still: the motion is the point, not the detail. */
export const CLIP_SIZE = { width: 640, height: 400 } as const;

/** One image of the README: its name, the page of the built `lateen` site, and what it shows. */
export interface Shot {
  readonly name: string;
  readonly path: string;
  /** Open the Page tools menu before shooting. */
  readonly menu?: boolean;
  readonly alt: string;
}

export const SHOTS: readonly Shot[] = [
  { name: "hero", path: "/themes/lateen/doc/", alt: "A Lateen documentation page with the sidebar, the article and the page outline." },
  { name: "rtl", path: "/themes/lateen/fa/doc/", alt: "The same page in Persian, mirrored for right-to-left reading." },
  { name: "agent-menu", path: "/themes/lateen/doc/", menu: true, alt: "The Page tools menu open, with copy as Markdown and open-in-an-agent actions." },
  { name: "api", path: "/themes/lateen/api/", alt: "An API reference page with the request, parameters and response." },
];

const SCHEMES: readonly Theme[] = ["light", "dark"];

/** The file name of one still. */
export function imageName(name: string, theme: Theme): string {
  return `${name}-${theme}.jpg`;
}

export const CLIP_NAME = "motion.gif";
export const CLIP_STILL_NAME = "motion-still.jpg";

/** The frames of the clip: the page, the menu opened, the page in right to left, and its menu opened; each with its hold in centiseconds. */
export const CLIP_FRAMES: readonly { readonly path: string; readonly menu: boolean; readonly delay: number }[] = [
  { path: "/themes/lateen/doc/", menu: false, delay: 150 },
  { path: "/themes/lateen/doc/", menu: true, delay: 200 },
  { path: "/themes/lateen/fa/doc/", menu: false, delay: 150 },
  { path: "/themes/lateen/fa/doc/", menu: true, delay: 200 },
];

/** Every file the script writes, by name. */
export function assetNames(): string[] {
  return [...SHOTS.flatMap((shot) => SCHEMES.map((theme) => imageName(shot.name, theme))), CLIP_NAME, CLIP_STILL_NAME].sort();
}

// --- The GIF writer ---------------------------------------------------------------------------------------------

/** A frame of RGBA pixels, row by row. */
export interface Frame {
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8Array;
  /** How long the frame shows, in centiseconds. */
  readonly delay: number;
}

/** The fixed 256-colour palette: a 6×6×6 cube, then 40 greys. Fixed, so a rerun cannot pick different colours. */
export function palette(): Uint8Array {
  const table = new Uint8Array(256 * 3);
  let at = 0;
  for (let r = 0; r < 6; r++) for (let g = 0; g < 6; g++) for (let b = 0; b < 6; b++) for (const v of [r, g, b]) table[at++] = v * 51;
  for (let i = 0; i < 40; i++) for (let c = 0; c < 3; c++) table[at++] = Math.round(((i + 0.5) * 255) / 40);
  return table;
}

/** The palette index nearest to one pixel: the cube step or the grey step, whichever is closer. */
export function nearest(r: number, g: number, b: number): number {
  const step = (v: number): number => Math.min(5, Math.round(v / 51));
  const cr = step(r);
  const cg = step(g);
  const cb = step(b);
  const cubeError = (r - cr * 51) ** 2 + (g - cg * 51) ** 2 + (b - cb * 51) ** 2;
  const mean = (r + g + b) / 3;
  const grey = Math.min(39, Math.max(0, Math.floor((mean * 40) / 255)));
  const level = ((grey + 0.5) * 255) / 40;
  const greyError = (r - level) ** 2 + (g - level) ** 2 + (b - level) ** 2;
  return greyError < cubeError ? 216 + grey : cr * 36 + cg * 6 + cb;
}

/** LZW codes of one frame's indices, packed as the GIF format wants them, 8-bit symbols. */
export function lzw(indices: Uint8Array): Uint8Array {
  const clear = 256;
  const end = 257;
  const out: number[] = [];
  let bits = 0;
  let count = 0;
  const emit = (code: number, size: number): void => {
    bits |= code << count;
    count += size;
    while (count >= 8) {
      out.push(bits & 255);
      bits >>>= 8;
      count -= 8;
    }
  };
  let size = 9;
  let next = 258;
  let dict = new Map<number, number>();
  emit(clear, size);
  let prefix = indices[0] as number;
  for (let i = 1; i < indices.length; i++) {
    const symbol = indices[i] as number;
    const key = (prefix << 8) | symbol;
    const found = dict.get(key);
    if (found !== undefined) {
      prefix = found;
      continue;
    }
    emit(prefix, size);
    if (next < 4096) {
      dict.set(key, next++);
      if (next > 1 << size && size < 12) size++;
    } else {
      emit(clear, size);
      dict = new Map();
      size = 9;
      next = 258;
    }
    prefix = symbol;
  }
  emit(prefix, size);
  emit(end, size);
  if (count > 0) out.push(bits & 255);
  return Uint8Array.from(out);
}

const word = (value: number): number[] => [value & 255, (value >> 8) & 255];

/** Writes the frames as one GIF that plays once. The same frames give the same bytes. */
export function encodeGif(frames: readonly Frame[]): Uint8Array {
  const first = frames[0];
  if (first === undefined) throw new Error("a clip needs at least one frame");
  const bytes: number[] = [...Buffer.from("GIF89a"), ...word(first.width), ...word(first.height), 0xf7, 0, 0, ...palette()];
  for (const frame of frames) {
    if (frame.width !== first.width || frame.height !== first.height) throw new Error("every frame of a clip has the same size");
    const indices = new Uint8Array(frame.width * frame.height);
    for (let i = 0; i < indices.length; i++) indices[i] = nearest(frame.rgba[i * 4] as number, frame.rgba[i * 4 + 1] as number, frame.rgba[i * 4 + 2] as number);
    bytes.push(0x21, 0xf9, 4, 0, ...word(frame.delay), 0, 0);
    bytes.push(0x2c, 0, 0, 0, 0, ...word(frame.width), ...word(frame.height), 0, 8);
    const data = lzw(indices);
    for (let at = 0; at < data.length; at += 255) {
      const chunk = data.subarray(at, at + 255);
      bytes.push(chunk.length, ...chunk);
    }
    bytes.push(0);
  }
  bytes.push(0x3b);
  return Uint8Array.from(bytes);
}

/** The length of a GIF in seconds: the sum of its frame delays. Reads the graphic control blocks, nothing else. */
export function gifSeconds(gif: Uint8Array): number {
  let total = 0;
  for (let i = 0; i + 7 < gif.length; i++) {
    if (gif[i] === 0x21 && gif[i + 1] === 0xf9 && gif[i + 2] === 4 && gif[i + 7] === 0) total += ((gif[i + 4] as number) | ((gif[i + 5] as number) << 8)) / 100;
  }
  return total;
}

/** Every way the files in `dir` break the limits: a missing name, an image over its cap, a clip too long or too large. */
export function sizeProblems(dir: string): string[] {
  const problems: string[] = [];
  for (const name of assetNames()) {
    const file = join(dir, name);
    if (!existsSync(file)) {
      problems.push(`${name} is missing`);
      continue;
    }
    const bytes = readFileSync(file);
    if (name === CLIP_NAME) {
      if (bytes.length > MAX_CLIP_BYTES) problems.push(`${name} is ${bytes.length} bytes; the limit is ${MAX_CLIP_BYTES}`);
      const seconds = gifSeconds(bytes);
      if (seconds > MAX_CLIP_SECONDS) problems.push(`${name} runs ${seconds} seconds; the limit is ${MAX_CLIP_SECONDS}`);
    } else if (bytes.length > MAX_IMAGE_BYTES) {
      problems.push(`${name} is ${bytes.length} bytes; the limit is ${MAX_IMAGE_BYTES}`);
    }
  }
  return problems;
}

// --- The shots --------------------------------------------------------------------------------------------------

async function open(page: Page, url: string, theme: Theme, menu: boolean): Promise<void> {
  await settle(page, url, { theme });
  // The English sidebar of the sample site has a Persian section; an English shot shows English labels only.
  if (!url.includes("/fa/")) {
    await page.evaluate(() => {
      for (const section of document.querySelectorAll(".sidebar-section, .sidebar-nav details, .sidebar-nav section")) {
        if (/[\u0600-\u06FF]/.test(section.querySelector("h2, summary")?.textContent ?? "")) (section as HTMLElement).style.display = "none";
      }
    });
  }
  if (menu) {
    await page.locator("details.doc-tools > summary").first().click();
    await page.locator("details.doc-tools[open] .page-agent-menu").first().waitFor();
  }
}

const still = (page: Page): Promise<Buffer> => page.screenshot({ type: "jpeg", quality: JPEG_QUALITY, animations: "disabled", caret: "hide", scale: "css" });

/** Decodes a PNG shot to RGBA at the clip size, in the browser, so the script needs no image library. */
async function pixels(browser: Browser, png: Buffer): Promise<Uint8Array> {
  const page = await browser.newPage();
  try {
    const encoded = await page.evaluate(
      async ({ data, width, height }) => {
        /* eslint-disable @typescript-eslint/no-explicit-any */
        const g = globalThis as any;
        const image = new g.Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const canvas = g.document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d");
        context.imageSmoothingQuality = "high";
        context.drawImage(image, 0, 0, width, height);
        const rgba = context.getImageData(0, 0, width, height).data as Uint8ClampedArray;
        let text = "";
        for (let i = 0; i < rgba.length; i += 8192) text += String.fromCharCode(...rgba.subarray(i, i + 8192));
        return g.btoa(text);
      },
      { data: png.toString("base64"), width: CLIP_SIZE.width, height: CLIP_SIZE.height },
    );
    return Uint8Array.from(Buffer.from(encoded, "base64"));
  } finally {
    await page.close();
  }
}

/** Shoots every file of `assetNames()` into `dir`, from a fresh build of the `lateen` preset. */
export async function shootAssets(dir: string): Promise<void> {
  mkdirSync(dir, { recursive: true });
  const work = mkdtempSync(join(tmpdir(), "readme-assets-"));
  await withCleanup(async (cleanup) => {
    cleanup.add(() => rmSync(work, { recursive: true, force: true }));
    buildGallery(work, BASE, [PRESET]);
    const server = await startServer(resolve(work), BASE);
    cleanup.add(() => server.close());
    const browser = await launchChromium();
    cleanup.add(() => browser.close());
    const context = await newVisualContext(browser, server.url, SIZE);
    const page = await context.newPage();
    const url = (path: string): string => `${server.url}${BASE}${path}`;
    for (const shot of SHOTS) {
      for (const theme of SCHEMES) {
        await open(page, url(shot.path), theme, shot.menu === true);
        writeFileSync(join(dir, imageName(shot.name, theme)), await still(page));
      }
    }
    const frames: Frame[] = [];
    for (const [index, frame] of CLIP_FRAMES.entries()) {
      await open(page, url(frame.path), "light", frame.menu);
      const png = await page.screenshot({ type: "png", animations: "disabled", caret: "hide", scale: "css" });
      if (index === 0) writeFileSync(join(dir, CLIP_STILL_NAME), await still(page));
      frames.push({ ...CLIP_SIZE, rgba: await pixels(browser, png), delay: frame.delay });
    }
    writeFileSync(join(dir, CLIP_NAME), encodeGif(frames));
  });
}

const sha = (file: string): string => createHash("sha256").update(readFileSync(file)).digest("hex");

/** The names whose bytes differ between the committed folder and a fresh one, or that only one of them has. */
export function differences(committed: string, fresh: string): string[] {
  const names = new Set([...(existsSync(committed) ? readdirSync(committed) : []), ...readdirSync(fresh)].filter((name) => /\.(jpg|gif)$/.test(name)));
  return [...names].sort().filter((name) => !existsSync(join(committed, name)) || !existsSync(join(fresh, name)) || sha(join(committed, name)) !== sha(join(fresh, name)));
}

async function main(): Promise<number> {
  const argv = process.argv.slice(2);
  const out = argv.includes("--out") ? (argv[argv.indexOf("--out") + 1] as string) : ASSET_DIR;
  try {
    if (argv.includes("--check")) {
      const fresh = mkdtempSync(join(tmpdir(), "readme-assets-fresh-"));
      try {
        await shootAssets(fresh);
        const problems = [...sizeProblems(fresh), ...differences(out, fresh).map((name) => `${name} differs from a fresh run`)];
        if (problems.length > 0) throw new Error(`${problems.join("\n")}\nRun the record-baselines workflow to refresh the committed images.`);
        console.log(`${assetNames().length} README assets match a fresh run`);
      } finally {
        rmSync(fresh, { recursive: true, force: true });
      }
      return 0;
    }
    await shootAssets(out);
    const problems = sizeProblems(out);
    if (problems.length > 0) throw new Error(problems.join("\n"));
    console.log(`wrote ${assetNames().length} README assets to ${out}`);
    return 0;
  } catch (error) {
    console.error(`FAIL: ${(error as Error).message}`);
    return 1;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exit(await main());
