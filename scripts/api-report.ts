// Generates the inventory of the public theme API from the code: the option schema keys, the component
// folders and their documented props, the layouts, the chrome folders, the custom properties the token
// build produces, and the package exports. Only the level map (`api/levels.json`) is hand-written; an
// item it does not name is `experimental`.
//
// Usage: node scripts/api-report.ts            print the report
//        node scripts/api-report.ts --write    refresh api/lateen.api.json
//        node scripts/api-report.ts --check    fail when api/lateen.api.json is stale
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DEPRECATIONS, type Deprecation } from "../src/deprecate.ts";
import type { ApiItem, ApiReport, ItemKind, Level } from "../src/stability.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

/** The committed report, relative to the package root. */
export const REPORT_FILE = "api/lateen.api.json";
/** The hand-written level map, relative to the package root. */
export const LEVELS_FILE = "api/levels.json";
/** The command that refreshes the committed report. */
export const REFRESH_COMMAND = "npm run api:report";

/** The level map: ids that are not `experimental`. Every other item is. */
export interface LevelMap {
  readonly stable: readonly string[];
  readonly internal: readonly string[];
}

const byCodeUnit = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, "utf8"));
}

/** Every dotted option path under a schema node, through nested objects and `oneOf` / `anyOf` variants. */
function optionPaths(node: unknown, prefix: string[] = [], out = new Set<string>()): Set<string> {
  if (node === null || typeof node !== "object") return out;
  const schema = node as { properties?: Record<string, unknown>; oneOf?: unknown[]; anyOf?: unknown[] };
  for (const [key, child] of Object.entries(schema.properties ?? {})) {
    out.add([...prefix, key].join("."));
    optionPaths(child, [...prefix, key], out);
  }
  for (const variant of [...(schema.oneOf ?? []), ...(schema.anyOf ?? [])]) optionPaths(variant, prefix, out);
  return out;
}

/** The member names a source file declares at the top level of its exported `*Props` types. */
export function propNames(source: string): string[] {
  const names = new Set<string>();
  for (const start of source.matchAll(/export\s+(?:type|interface)\s+\w*Props\b[^{=]*(?:=\s*)?(?:Readonly<)?\s*\{/g)) {
    let depth = 1;
    let index = (start.index ?? 0) + start[0].length;
    let member = "";
    while (index < source.length && depth > 0) {
      const char = source[index] ?? "";
      if (source.startsWith("//", index)) {
        index = source.indexOf("\n", index);
        if (index === -1) break;
        continue;
      }
      if (source.startsWith("/*", index)) {
        const end = source.indexOf("*/", index);
        index = end === -1 ? source.length : end + 2;
        continue;
      }
      const arrow = char === ">" && source[index - 1] === "=";
      if (char === "{" || char === "(" || char === "[" || char === "<") depth++;
      else if (char === "}" || char === ")" || char === "]" || (char === ">" && !arrow)) depth--;
      if (depth === 1) member += char;
      if (depth === 0 || (depth === 1 && (char === ";" || char === "," || char === "\n"))) {
        const name = /^\s*(?:readonly\s+)?(?:"([^"]+)"|'([^']+)'|([A-Za-z_$][\w$]*))\??\s*:/.exec(member);
        const found = name?.[1] ?? name?.[2] ?? name?.[3];
        if (found !== undefined) names.add(found);
        member = "";
      }
      index++;
    }
  }
  return [...names];
}

function folders(dir: string, withFile?: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && (withFile === undefined || existsSync(join(dir, entry.name, withFile))))
    .map((entry) => entry.name)
    .sort(byCodeUnit);
}

/** The custom properties a CSS file declares at the start of a line. */
function customProperties(css: string): string[] {
  return [...new Set([...css.matchAll(/^\s*(--[a-z0-9-]+)\s*:/gm)].map((match) => match[1] ?? ""))].sort(byCodeUnit);
}

/** One item of the inventory before levels are applied. */
interface Raw {
  readonly kind: ItemKind;
  readonly name: string;
  readonly overridable?: true;
}

/** The inventory of `root`, unsorted and without levels. */
function inventory(root: string): Raw[] {
  const raw: Raw[] = [];
  const schema = join(root, "schema/options.schema.json");
  if (existsSync(schema)) for (const name of optionPaths(readJson(schema))) raw.push({ kind: "option", name });

  for (const name of folders(join(root, "components"), "index.ts")) {
    raw.push({ kind: "component", name, overridable: true });
    const source = readFileSync(join(root, "components", name, "index.ts"), "utf8");
    for (const prop of propNames(source)) raw.push({ kind: "prop", name: `${name}.${prop}` });
  }
  const layouts = join(root, "layouts");
  if (existsSync(layouts)) {
    for (const entry of readdirSync(layouts, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith(".ts")) raw.push({ kind: "layout", name: entry.name.slice(0, -3), overridable: true });
    }
  }
  for (const name of folders(join(root, "chrome"))) raw.push({ kind: "chrome", name });

  const tokens = join(root, "styles/tokens.css");
  if (existsSync(tokens)) for (const name of customProperties(readFileSync(tokens, "utf8"))) raw.push({ kind: "css-property", name });

  const pkg = join(root, "package.json");
  if (existsSync(pkg)) {
    const exports = (readJson(pkg) as { exports?: Record<string, unknown> }).exports ?? {};
    for (const name of Object.keys(exports)) raw.push({ kind: "export", name });
  }
  return raw;
}

/** Reads the level map of `root`; a missing file means every item is experimental. */
export function readLevels(root: string): LevelMap {
  const file = join(root, LEVELS_FILE);
  if (!existsSync(file)) return { stable: [], internal: [] };
  const map = readJson(file) as Partial<LevelMap>;
  return { stable: map.stable ?? [], internal: map.internal ?? [] };
}

/** The ids the level map names that the inventory does not have. A stale entry hides a removal. */
export function staleLevelEntries(report: ApiReport, levels: LevelMap): string[] {
  const ids = new Set(report.items.map((item) => item.id));
  return [...levels.stable, ...levels.internal].filter((id) => !ids.has(id)).sort(byCodeUnit);
}

/**
 * The API report of the package at `root`. A prop has the level of its component unless the map names
 * it; a deprecation record is attached to its item, and adds the item when the code no longer lists it.
 */
export function buildReport(root: string = ROOT, deprecations: readonly Deprecation[] = DEPRECATIONS, levels: LevelMap = readLevels(root)): ApiReport {
  const stable = new Set(levels.stable);
  const internal = new Set(levels.internal);
  const own = (id: string): Level | undefined => (stable.has(id) ? "stable" : internal.has(id) ? "internal" : undefined);

  const raw = new Map<string, Raw>();
  for (const item of inventory(root)) raw.set(`${item.kind}:${item.name}`, item);
  for (const { item } of deprecations) {
    const [kind, ...rest] = item.split(":");
    if (!raw.has(item)) raw.set(item, { kind: kind as ItemKind, name: rest.join(":") });
  }
  const records = new Map(deprecations.map((deprecation) => [deprecation.item, deprecation]));

  const items: ApiItem[] = [];
  for (const [id, item] of [...raw].sort(([a], [b]) => byCodeUnit(a, b))) {
    const parent = item.kind === "prop" ? `component:${item.name.slice(0, item.name.indexOf("."))}` : undefined;
    const level = own(id) ?? (parent === undefined ? undefined : own(parent)) ?? "experimental";
    const record = records.get(id);
    items.push({
      id,
      kind: item.kind,
      name: item.name,
      level,
      ...(item.overridable === true ? { overridable: true as const } : {}),
      ...(record === undefined
        ? {}
        : { deprecated: { since: record.since, removedIn: record.removedIn, ...(record.replacement === undefined ? {} : { replacement: record.replacement }) } }),
    });
  }
  return { reportVersion: 1, package: "@velella/lateen", items };
}

/** The report as committed: one item per line, so a change reads as a diff of items. */
export function formatReport(report: ApiReport): string {
  const lines = report.items.map((item) => `    ${JSON.stringify(item)}`).join(",\n");
  return `{\n  "reportVersion": ${report.reportVersion},\n  "package": ${JSON.stringify(report.package)},\n  "items": [\n${lines}\n  ]\n}\n`;
}

/** Why the committed report differs from the code, or `undefined` when it is current. */
export function staleReason(root: string = ROOT): string | undefined {
  const file = join(root, REPORT_FILE);
  const fresh = formatReport(buildReport(root));
  const stale = staleLevelEntries(buildReport(root), readLevels(root));
  if (stale.length > 0) {
    return `${LEVELS_FILE} names items the code no longer has: ${stale.join(", ")}. Remove them, or deprecate the item first.`;
  }
  if (!existsSync(file)) return `${REPORT_FILE} is missing. Run \`${REFRESH_COMMAND}\` and commit it.`;
  if (readFileSync(file, "utf8") !== fresh) return `${REPORT_FILE} is stale. Run \`${REFRESH_COMMAND}\` and commit the change.`;
  return undefined;
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv.includes("--write")) {
    writeFileSync(join(ROOT, REPORT_FILE), formatReport(buildReport(ROOT)));
    console.log(`Wrote ${REPORT_FILE}.`);
  } else if (process.argv.includes("--check")) {
    const reason = staleReason(ROOT);
    if (reason !== undefined) {
      console.error(reason);
      process.exit(1);
    }
    console.log(`${REPORT_FILE} is current.`);
  } else {
    process.stdout.write(formatReport(buildReport(ROOT)));
  }
}
