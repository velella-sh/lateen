/*
 * The stability checker (spec/theme-api/v1.md). `checkSite(dir)` tells a site which parts of the public
 * theme API it uses that are not `stable`: an experimental, deprecated or internal item, or something
 * the API report does not list. It reads only the site's `mizzen.yml`, the directives in its Markdown
 * content and its override folder, compares them with the API report the installed package ships, and
 * changes nothing. The result is the versioned JSON of `schema/stability-report.schema.json`.
 *
 * The checker needs no engine and no build: it runs from a project that has only this package.
 */

import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { isRecord } from "./guards.ts";

/** What an item promises. A new item is `experimental` until the level map says otherwise. */
export type Level = "stable" | "experimental" | "internal";

/** The kinds of public item the API report lists. */
export type ItemKind = "option" | "component" | "prop" | "layout" | "chrome" | "css-property" | "export";

/** One public item in `api/lateen.api.json`. */
export interface ApiItem {
  /** `<kind>:<name>`, unique in the report. */
  readonly id: string;
  readonly kind: ItemKind;
  /** The dotted option path, folder name, `component.prop`, `--custom-property` or export path. */
  readonly name: string;
  readonly level: Level;
  /** A site may replace this unit through `theme.overrides`. */
  readonly overridable?: true;
  /** The announced removal, when the item is deprecated. */
  readonly deprecated?: { readonly since: string; readonly removedIn: string; readonly replacement?: string };
}

/** The committed API report. */
export interface ApiReport {
  readonly reportVersion: 1;
  readonly package: string;
  readonly items: readonly ApiItem[];
}

/** One rule of the specification. Its ID is stable. */
export interface Rule {
  readonly id: string;
  readonly title: string;
  /** What checks the rule: the report generator, CI, the build, or this checker. */
  readonly enforcedBy: "report" | "ci" | "build" | "checker";
}

/** The rules of `spec/theme-api/v1.md`. A test keeps this list and the specification's IDs identical. */
export const RULES: readonly Rule[] = [
  { id: "TA-001", title: "Every public item has exactly one level: stable, experimental or internal.", enforcedBy: "report" },
  { id: "TA-002", title: "An item the level map does not name is experimental.", enforcedBy: "report" },
  { id: "TA-003", title: "The API report is generated from code and committed; a stale report fails the tests.", enforcedBy: "ci" },
  { id: "TA-010", title: "A stable item is removed or changed incompatibly only after one release with a deprecation record.", enforcedBy: "ci" },
  { id: "TA-011", title: "An experimental item may change or go in any release; the checker reports each use.", enforcedBy: "checker" },
  { id: "TA-012", title: "An internal item is not for sites; the checker reports each use.", enforcedBy: "checker" },
  { id: "TA-020", title: "A deprecated item keeps working and the build says so once per item.", enforcedBy: "build" },
  { id: "TA-021", title: "A deprecation names the replacement and the release that removes the item, and the API report records both.", enforcedBy: "report" },
  { id: "TA-022", title: "The checker reports each use of a deprecated item with its replacement and removal release.", enforcedBy: "checker" },
  { id: "TA-030", title: "The checker reads only mizzen.yml, content directives and the override folder, and changes nothing.", enforcedBy: "checker" },
  { id: "TA-031", title: "The checker writes a versioned JSON report that follows schema/stability-report.schema.json.", enforcedBy: "checker" },
  { id: "TA-032", title: "The checker reports each option or override name that the API report does not list.", enforcedBy: "checker" },
  { id: "TA-040", title: "The theme declares the engine contract range it needs and fails early, with a clear message, outside it.", enforcedBy: "build" },
];

/** One use of a non-stable item. */
export interface StabilityFinding {
  readonly rule: string;
  /** The item id, such as `component:hero` or `option:images.zoom`. */
  readonly item: string;
  readonly kind: ItemKind;
  /** The level the API report gives the item. Absent when the report does not list it. */
  readonly level?: Level;
  readonly message: string;
  /** The checked file, relative to the site folder with `/` separators. */
  readonly file: string;
  /** The key path in `mizzen.yml`, for a use that has no line. */
  readonly path?: string;
  readonly line?: number;
  readonly replacement?: string;
  readonly removedIn?: string;
}

/** What `checkSite` returns and what the JSON report holds. */
export interface StabilityReport {
  readonly reportVersion: 1;
  readonly tool: "@velella/lateen/stability";
  /** The version of the installed package whose API report was used. */
  readonly lateen: string;
  readonly summary: { readonly experimental: number; readonly deprecated: number; readonly internal: number; readonly unknown: number };
  readonly findings: readonly StabilityFinding[];
  readonly rules: readonly Rule[];
}

const PACKAGE_URL = new URL("../package.json", import.meta.url);
const REPORT_URL = new URL("../api/lateen.api.json", import.meta.url);

/** The API report this package ships. */
export function shippedApiReport(): ApiReport {
  return JSON.parse(readFileSync(fileURLToPath(REPORT_URL), "utf8")) as ApiReport;
}

function packageVersion(): string {
  return (JSON.parse(readFileSync(fileURLToPath(PACKAGE_URL), "utf8")) as { version: string }).version;
}

const SOURCE_EXTENSIONS = new Set([".css", ".ts", ".tsx", ".mts", ".js", ".jsx", ".mjs"]);
const SKIPPED_FOLDERS = new Set(["node_modules", "out", "dist"]);
const MAX_FILE_BYTES = 1_000_000;

/** The folder's files below `root`, sorted, without links, dot folders or build output. */
function filesUnder(root: string, keep: (file: string) => boolean): string[] {
  const found: string[] = [];
  const visit = (folder: string): void => {
    for (const entry of readdirSync(folder, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (entry.isSymbolicLink() || entry.name.startsWith(".")) continue;
      const path = join(folder, entry.name);
      if (entry.isDirectory()) {
        if (!SKIPPED_FOLDERS.has(entry.name)) visit(path);
      } else if (entry.isFile() && keep(path)) {
        found.push(path);
      }
    }
  };
  visit(root);
  return found;
}

function readText(file: string): string | undefined {
  try {
    return lstatSync(file).size > MAX_FILE_BYTES ? undefined : readFileSync(file, "utf8");
  } catch {
    return undefined;
  }
}

/** Evaluates one use against the report and appends a finding when the item is not plainly stable. */
class Collector {
  readonly findings: StabilityFinding[] = [];
  private readonly seen = new Set<string>();
  private readonly items: ReadonlyMap<string, ApiItem>;
  /** Item ids that have a child, so the option walk knows where to descend. */
  readonly parents: ReadonlySet<string>;

  constructor(report: ApiReport) {
    this.items = new Map(report.items.map((item) => [item.id, item]));
    this.parents = new Set(
      report.items.filter((item) => item.kind === "option" && item.name.includes(".")).map((item) => item.id.slice(0, item.id.lastIndexOf("."))),
    );
  }

  has(id: string): boolean {
    return this.items.has(id);
  }

  /** Reports the use of `id`. `unknownIsFinding` makes an unlisted item a TA-032 finding. */
  use(id: string, kind: ItemKind, where: { file: string; path?: string; line?: number }, unknownIsFinding = false): void {
    const item = this.items.get(id);
    const name = id.slice(id.indexOf(":") + 1);
    if (item === undefined) {
      if (unknownIsFinding) this.add({ rule: "TA-032", item: id, kind, message: `${name} is not in the API report, so nothing promises it.`, ...where });
      return;
    }
    if (item.deprecated !== undefined) {
      const { removedIn, replacement } = item.deprecated;
      const use = replacement === undefined ? "" : `; use ${replacement.slice(replacement.indexOf(":") + 1)} instead`;
      this.add({
        rule: "TA-022",
        item: id,
        kind,
        level: item.level,
        message: `${name} is deprecated and will be removed in ${removedIn}${use}.`,
        removedIn,
        ...(replacement === undefined ? {} : { replacement }),
        ...where,
      });
    } else if (item.level === "experimental") {
      this.add({ rule: "TA-011", item: id, kind, level: "experimental", message: `${name} is experimental and may change in any release.`, ...where });
    } else if (item.level === "internal") {
      this.add({ rule: "TA-012", item: id, kind, level: "internal", message: `${name} is internal and is not meant for sites.`, ...where });
    }
  }

  private add(finding: StabilityFinding): void {
    const key = `${finding.file}\0${finding.line ?? ""}\0${finding.path ?? ""}\0${finding.item}`;
    if (this.seen.has(key)) return;
    this.seen.add(key);
    this.findings.push(finding);
  }
}

/** Every option path a site writes, checked; descends only where the report lists children. */
function walkOptions(collector: Collector, value: unknown, prefix: string, yamlPath: string): void {
  if (!isRecord(value)) return;
  for (const key of Object.keys(value).sort()) {
    const name = prefix === "" ? key : `${prefix}.${key}`;
    const here = `${yamlPath}.${key}`;
    collector.use(`option:${name}`, "option", { file: "mizzen.yml", path: here }, true);
    if (collector.parents.has(`option:${name}`)) walkOptions(collector, value[key], name, here);
  }
}

/** The line-by-line view of Markdown without fenced code and front matter, with 1-based line numbers. */
function proseLines(text: string): { line: number; text: string }[] {
  const lines = text.split("\n");
  let start = 0;
  if (lines[0]?.trim() === "---") {
    const end = lines.findIndex((line, index) => index > 0 && line.trim() === "---");
    if (end > 0) start = end + 1;
  }
  const out: { line: number; text: string }[] = [];
  let fence: string | undefined;
  for (let index = start; index < lines.length; index++) {
    const line = lines[index] ?? "";
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (marker !== undefined) {
      if (fence === undefined) fence = marker[0];
      else if (marker[0] === fence) fence = undefined;
      continue;
    }
    if (fence === undefined) out.push({ line: index + 1, text: line });
  }
  return out;
}

/** The front-matter `layout:` of a page, with its line. */
function layoutOf(text: string): { name: string; line: number } | undefined {
  const lines = text.split("\n");
  if (lines[0]?.trim() !== "---") return undefined;
  for (let index = 1; index < lines.length; index++) {
    const line = lines[index] ?? "";
    if (line.trim() === "---") return undefined;
    const match = /^layout:\s*["']?([a-z][a-z0-9-]*)["']?\s*$/.exec(line);
    if (match?.[1] !== undefined) return { name: match[1], line: index + 1 };
  }
  return undefined;
}

const DIRECTIVE = /(?<![\w:]):{1,3}([a-z][a-z0-9-]*)(?=[[{\s]|$)/g;
const ATTRIBUTE_KEY = /([A-Za-z_][\w-]*)\s*=/g;

function attributeKeys(source: string): string[] {
  return [...source.matchAll(ATTRIBUTE_KEY)].map((match) => match[1] ?? "");
}

/** Checks one Markdown page: its layout, its directives, and each directive's attribute names. */
function checkPage(collector: Collector, file: string, text: string): void {
  const layout = layoutOf(text);
  if (layout !== undefined) collector.use(`layout:${layout.name}`, "layout", { file, line: layout.line });

  const useComponent = (name: string, line: number, keys: readonly string[]): void => {
    if (!collector.has(`component:${name}`)) return;
    collector.use(`component:${name}`, "component", { file, line });
    for (const key of keys) collector.use(`prop:${name}.${key}`, "prop", { file, line });
  };
  for (const { line, text: source } of proseLines(text)) {
    for (const match of source.matchAll(DIRECTIVE)) {
      const name = match[1] ?? "";
      const rest = source.slice((match.index ?? 0) + match[0].length);
      const attributes = /^(?:\[[^\]]*\])?\{([^}]*)\}/.exec(rest)?.[1] ?? "";
      useComponent(name, line, attributeKeys(attributes));
    }
    for (const tag of source.matchAll(/<sl-component\b([^>]*)>/g)) {
      const attributes = tag[1] ?? "";
      const name = /\bname=["']([a-z][a-z0-9-]*)["']/.exec(attributes)?.[1];
      if (name !== undefined) useComponent(name, line, attributeKeys(attributes).filter((key) => key !== "name"));
    }
  }
}

/** The override files a site declares: the mapped entry modules, their CSS sidecars and the `overrides/` folder. */
function overrideFiles(dir: string, root: string, overrides: unknown): string[] {
  const files = new Set<string>();
  const inside = (path: string): boolean => {
    try {
      const real = realpathSync(path);
      return real === root || real.startsWith(root + sep);
    } catch {
      return false;
    }
  };
  const add = (path: string): void => {
    if (inside(path) && lstatSync(path).isFile() && SOURCE_EXTENSIONS.has(extname(path))) files.add(path);
  };
  if (isRecord(overrides)) {
    for (const group of ["components", "layouts"]) {
      const map = overrides[group];
      if (!isRecord(map)) continue;
      for (const target of Object.values(map)) {
        if (typeof target !== "string") continue;
        const path = resolve(dir, target);
        if (existsSync(path)) add(path);
        const sidecar = path.slice(0, path.length - extname(path).length) + ".css";
        if (existsSync(sidecar)) add(sidecar);
      }
    }
  }
  const folder = join(dir, "overrides");
  if (existsSync(folder) && inside(folder)) {
    for (const file of filesUnder(folder, (path) => SOURCE_EXTENSIONS.has(extname(path)))) add(file);
  }
  return [...files].sort();
}

/** The names of one override group (`components` or `layouts`) a site declares. */
function overrideNames(overrides: unknown, group: string): string[] {
  if (!isRecord(overrides) || !isRecord(overrides[group])) return [];
  return Object.keys(overrides[group]).sort();
}

/**
 * Lists every use of an experimental, deprecated or internal item, and of a name the API report does not
 * list, in the site at `dir`. `report` defaults to the API report of the installed package. Nothing in
 * `dir` is written.
 */
export function checkSite(dir: string, options: { readonly report?: ApiReport } = {}): StabilityReport {
  const root = realpathSync(resolve(dir));
  const configFile = join(root, "mizzen.yml");
  if (!existsSync(configFile)) throw new Error(`No mizzen.yml in ${dir}; the checker reads a site folder.`);
  const config: unknown = parse(readFileSync(configFile, "utf8"));
  const theme = isRecord(config) && isRecord(config.theme) ? config.theme : {};
  const collector = new Collector(options.report ?? shippedApiReport());

  walkOptions(collector, theme.options, "", "theme.options");
  for (const [group, kind] of [["components", "component"], ["layouts", "layout"]] as const) {
    for (const name of overrideNames(theme.overrides, group)) {
      collector.use(`${kind}:${name}`, kind, { file: "mizzen.yml", path: `theme.overrides.${group}.${name}` }, true);
    }
  }
  for (const file of overrideFiles(root, root, theme.overrides)) {
    const text = readText(file);
    if (text === undefined) continue;
    const name = relative(root, file).split(sep).join("/");
    text.split("\n").forEach((source, index) => {
      for (const match of source.matchAll(/--[a-z][a-z0-9-]*/g)) {
        collector.use(`css-property:${match[0]}`, "css-property", { file: name, line: index + 1 });
      }
    });
  }
  for (const file of filesUnder(root, (path) => extname(path) === ".md")) {
    const text = readText(file);
    if (text !== undefined) checkPage(collector, relative(root, file).split(sep).join("/"), text);
  }

  const findings = [...collector.findings].sort(
    (a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0) || (a.line ?? 0) - (b.line ?? 0) || (a.item < b.item ? -1 : a.item > b.item ? 1 : 0),
  );
  const count = (rule: string): number => findings.filter((finding) => finding.rule === rule).length;
  return {
    reportVersion: 1,
    tool: "@velella/lateen/stability",
    lateen: packageVersion(),
    summary: { experimental: count("TA-011"), deprecated: count("TA-022"), internal: count("TA-012"), unknown: count("TA-032") },
    findings,
    rules: RULES,
  };
}
