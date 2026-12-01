// Writes `site/_data/theme-gallery.json` and `site/themes.md`. The data file holds every cell of the gallery (preset × layout × direction) with its URL, its
// preset's description, the paths of its light and dark images, and the `mizzen.yml` snippet and Theme Studio link
// of its preset. The page is rendered from that data with existing Markdown blocks only, so the page and the data
// cannot disagree. Both files are sorted and carry no timestamp, so two runs give the same bytes.
// Usage: node scripts/theme-gallery-data.ts [--check]   (--check fails when a committed file is stale)
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Ajv2020 } from "ajv/dist/2020.js";
import { parse, stringify } from "yaml";
import { resolveBrand } from "../src/brand.ts";
import { cellPath, galleryPresets, loadManifest, root, type GalleryManifest } from "./build-theme-gallery.ts";

export const DATA_FILE = join(root, "site/_data/theme-gallery.json");
export const PAGE_FILE = join(root, "site/themes.md");

/** The fixed names of the four images next to every built cell: scheme, and desktop or mobile width. */
export const IMAGE_NAMES = {
  light: "shot-light.jpg",
  dark: "shot-dark.jpg",
  lightMobile: "shot-light-mobile.jpg",
  darkMobile: "shot-dark-mobile.jpg",
} as const;

export type ImageKey = keyof typeof IMAGE_NAMES;

/**
 * One line about each preset. The preset files carry brand options only, so the words live here; a preset
 * without a line fails the data build, which keeps a new preset from joining the gallery unlabelled.
 */
export const PRESET_DESCRIPTIONS: Readonly<Record<string, string>> = {
  clay: "Warm, roomy, and rounded: an earth accent with large corners.",
  ebb: "A teal accent on the shared family page, panel and text colours.",
  graphite: "Grey, dense, and square: a neutral accent for reference-heavy sites.",
  harbor: "Cool and calm: a blue accent with the shipped corner scale.",
  lateen: "A blue accent on the shared family page, panel and text colours.",
  mizzen: "An amber accent on the shared family page, panel and text colours.",
  offing: "A violet accent on the shared family page, panel and text colours.",
  orchard: "Green and compact-cornered: a calm accent for guides and handbooks.",
  plum: "A soft violet accent with the shipped corner scale.",
};

export interface GalleryCell {
  /** `<preset>/<cell path>`, such as `harbor/fa/doc`. Unique. */
  readonly id: string;
  readonly layout: string;
  readonly direction: "ltr" | "rtl";
  /** Root-relative to the site, without its base: `/themes/harbor/fa/doc/`. */
  readonly url: string;
  /** Image paths relative to the site root, without its base. */
  readonly images: Readonly<Record<ImageKey, string>>;
}

export interface GalleryPreset {
  readonly name: string;
  readonly description: string;
  /** The `mizzen.yml` fragment that selects this preset, as shipped. */
  readonly snippet: string;
  /** The Theme Studio link that opens this preset, without the site base. */
  readonly studio: string;
  readonly cells: readonly GalleryCell[];
}

export interface GalleryData {
  readonly version: 1;
  readonly layouts: readonly string[];
  readonly directions: readonly string[];
  readonly presets: readonly GalleryPreset[];
}

/** The `mizzen.yml` fragment of one preset: only `theme.options.preset`, with no brand overrides. */
export function presetSnippet(preset: string): string {
  return stringify({ theme: { options: { preset } } });
}

/** Every way a snippet fails to be a valid option set: the schema, then the brand resolver. */
export function snippetProblems(snippet: string, preset: string): string[] {
  const schema = JSON.parse(readFileSync(join(root, "schema/options.schema.json"), "utf8")) as object;
  const validate = new Ajv2020({ strict: false, allErrors: true }).compile(schema);
  const options = (parse(snippet) as { theme?: { options?: unknown } }).theme?.options;
  const problems: string[] = [];
  if (!validate(options)) problems.push(...(validate.errors ?? []).map((error) => `${error.instancePath || "/"} ${error.message ?? "is invalid"}`));
  const resolved = resolveBrand(options);
  for (const problem of resolved.problems) problems.push(`${problem.option}: ${problem.message}`);
  if (resolved.brand?.preset !== preset) problems.push(`the snippet resolves to ${resolved.brand?.preset ?? "no preset"}, not ${preset}`);
  return problems;
}

/** The gallery data for the given presets and manifest; throws on a missing description or an invalid snippet. */
export function galleryData(presets: readonly string[] = galleryPresets(), manifest: GalleryManifest = loadManifest()): GalleryData {
  return {
    version: 1,
    layouts: manifest.layouts.map((entry) => entry.layout),
    directions: manifest.directions.map((entry) => entry.direction),
    presets: [...presets].sort().map((name) => {
      const description = PRESET_DESCRIPTIONS[name];
      if (description === undefined) throw new Error(`preset ${name} has no description in PRESET_DESCRIPTIONS`);
      const snippet = presetSnippet(name);
      const problems = snippetProblems(snippet, name);
      if (problems.length > 0) throw new Error(`the snippet of ${name} is invalid: ${problems.join("; ")}`);
      const cells = manifest.layouts.flatMap((layout) =>
        manifest.directions.map((direction): GalleryCell => {
          const path = cellPath(layout, direction);
          const folder = `themes/${name}/${path}`;
          return {
            id: `${name}/${path}`.replace(/\/$/, ""),
            layout: layout.layout,
            direction: direction.direction,
            url: `/${folder}`,
            images: {
              light: `${folder}${IMAGE_NAMES.light}`,
              dark: `${folder}${IMAGE_NAMES.dark}`,
              lightMobile: `${folder}${IMAGE_NAMES.lightMobile}`,
              darkMobile: `${folder}${IMAGE_NAMES.darkMobile}`,
            },
          };
        }),
      );
      return { name, description, snippet, studio: `/theme-studio/?preset=${name}`, cells };
    }),
  };
}

/** The exact bytes of the data file. */
export function renderGalleryData(data: GalleryData = galleryData()): string {
  return `${JSON.stringify(data, null, 2)}\n`;
}

/** Where the site is deployed. Cell pages are built apart from the site, so the page links to them by full address. */
export const SITE_ORIGIN = "https://velella.sh/lateen";

const title = (name: string): string => `${name.charAt(0).toUpperCase()}${name.slice(1)}`;
const LAYOUT_TITLES: Readonly<Record<string, string>> = { home: "Home", doc: "Doc", api: "API", record: "Record" };
const DIRECTION_WORDS: Readonly<Record<string, string>> = { ltr: "left to right", rtl: "right to left" };

/** The alt text of one image: it names the preset, layout, direction and scheme. */
export function imageAlt(preset: string, cell: GalleryCell, scheme: "light" | "dark", size: "desktop" | "mobile" = "desktop"): string {
  const layout = LAYOUT_TITLES[cell.layout] ?? cell.layout;
  return `${title(preset)} preset, ${layout} layout, ${DIRECTION_WORDS[cell.direction]}, ${scheme} theme${size === "mobile" ? ", narrow screen" : ""}.`;
}

/**
 * The gallery page: one section per preset with its home images side by side, a table of plain links to every
 * layout in both directions, its snippet and its Theme Studio link. Every cell link and snippet is in the text,
 * so the page works without JavaScript and its Markdown twin lists the same cells.
 */
export function renderGalleryPage(data: GalleryData = galleryData()): string {
  const lines: string[] = [
    "---",
    "title: Theme gallery",
    "description: Every preset on the same content, in four layouts, left to right and right to left, in light and dark.",
    "layout: doc",
    "permalink: /themes/",
    "---",
    "",
    "<!-- Generated by scripts/theme-gallery-data.ts from site/_data/theme-gallery.json. Do not edit by hand. -->",
    "",
    "Each preset below is built on one generic site, with that preset's options and nothing else. A cell is one preset, one layout and one reading direction: a page of its own at a fixed address. Each page has its own theme toggle, so light and dark are two states of one page, and the two images of a preset show them side by side.",
    "",
    "The images show the home layout. Open any layout in the table to see the page itself, and copy the snippet into `mizzen.yml` to use the preset on your site.",
    "",
    "## Presets",
    "",
    ...data.presets.map((preset) => `- [${title(preset.name)}](#${preset.name}): ${preset.description}`),
  ];
  for (const preset of data.presets) {
    const home = preset.cells.find((cell) => cell.layout === data.layouts[0] && cell.direction === data.directions[0]);
    if (home === undefined) throw new Error(`preset ${preset.name} has no home cell`);
    lines.push("", `## ${title(preset.name)}`, "", preset.description, "");
    lines.push("| Light | Dark |", "| --- | --- |");
    lines.push(`| ![${imageAlt(preset.name, home, "light")}](${SITE_ORIGIN}/${home.images.light}) | ![${imageAlt(preset.name, home, "dark")}](${SITE_ORIGIN}/${home.images.dark}) |`);
    lines.push("", `| Layout | ${data.directions.map((direction) => DIRECTION_WORDS[direction] ?? direction).join(" | ")} |`, `| --- | ${data.directions.map(() => "---").join(" | ")} |`);
    for (const layout of data.layouts) {
      const cells = data.directions.map((direction) => preset.cells.find((cell) => cell.layout === layout && cell.direction === direction));
      const links = cells.map((cell, at) => {
        if (cell === undefined) throw new Error(`preset ${preset.name} has no ${layout} cell for ${data.directions[at]}`);
        return `[${title(preset.name)} ${LAYOUT_TITLES[layout] ?? layout}, ${DIRECTION_WORDS[cell.direction]}](${SITE_ORIGIN}${cell.url})`;
      });
      lines.push(`| ${LAYOUT_TITLES[layout] ?? layout} | ${links.join(" | ")} |`);
    }
    lines.push("", "Copy this into `mizzen.yml`:", "", "```yaml", preset.snippet.trimEnd(), "```", "", `[Try ${title(preset.name)} in Theme Studio](..${preset.studio})`);
  }
  return `${lines.join("\n")}\n`;
}

/** The committed files that differ from what the current presets and fixture produce. */
export function staleFiles(files: { readonly data: string; readonly page: string } = { data: DATA_FILE, page: PAGE_FILE }): string[] {
  const data = galleryData();
  const wanted: readonly (readonly [string, string])[] = [
    [files.data, renderGalleryData(data)],
    [files.page, renderGalleryPage(data)],
  ];
  return wanted.filter(([file, text]) => {
    try {
      return readFileSync(file, "utf8") !== text;
    } catch {
      return true;
    }
  }).map(([file]) => file);
}

export function main(argv = process.argv.slice(2)): number {
  if (argv.includes("--check")) {
    const stale = staleFiles();
    for (const file of stale) console.error(`FAIL: ${file} is stale; run \`node scripts/theme-gallery-data.ts\``);
    return stale.length === 0 ? 0 : 1;
  }
  const data = galleryData();
  writeFileSync(DATA_FILE, renderGalleryData(data));
  writeFileSync(PAGE_FILE, renderGalleryPage(data));
  console.log(`wrote ${DATA_FILE}\nwrote ${PAGE_FILE}`);
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exit(main());
