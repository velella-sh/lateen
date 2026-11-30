// The site policy check (epic org-sites #1269; issue org-sites-1 #1398).
//
// The organization's rule: a site uses only presets and theme options. It has no `theme.overrides`
// entry with a CSS sidecar, ships no stylesheet of its own, and writes no inline `<style>` or `style`
// attribute in its pages. This check reads a site's source folder and `mizzen.yml` and reports every
// breach. It needs no browser and no extra package, and it is opt-in: nothing in Lateen forbids
// `theme.overrides` for other users.
//
// Usage: import { checkSitePolicy } from "@velella/lateen/visual";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { extname, join, relative, resolve, sep } from "node:path";

/** The rules the check reports, one id each. */
export const POLICY_RULES = ["override-sidecar", "stylesheet", "inline-style-element", "inline-style-attribute"] as const;
export type PolicyRule = (typeof POLICY_RULES)[number];

/** One breach: the rule, the file (relative to the site folder, with `/` separators) and where in it. */
export interface PolicyFinding {
  readonly rule: PolicyRule;
  readonly file: string;
  /** 1-based line of the match; absent for a whole file. */
  readonly line?: number;
  readonly message: string;
}

export interface SitePolicyReport {
  /** True when nothing breaks the policy. */
  readonly ok: boolean;
  readonly findings: readonly PolicyFinding[];
  /** The lines to print. */
  readonly lines: readonly string[];
}

export interface SitePolicyOptions {
  /** Folder names never walked, in addition to {@link SKIPPED_FOLDERS}. */
  readonly ignore?: readonly string[];
}

/** Folders that hold dependencies or build output, not the site's own source. */
export const SKIPPED_FOLDERS: readonly string[] = ["node_modules", ".git", ".mizzen", "out", "dist", "_site", "build"];

const PAGE_EXTENSIONS = new Set([".md", ".mdx", ".html", ".htm"]);
const CONFIG_FILES = ["mizzen.yml", "mizzen.yaml"];

/** Reads the `theme.overrides` paths of a site's config: the block-style `kind: group: name: path` entries. */
export function readOverridePaths(yaml: string): string[] {
  const lines = yaml.split(/\r?\n/);
  const paths: string[] = [];
  let themeIndent = -1;
  let overridesIndent = -1;
  for (const raw of lines) {
    const text = raw.replace(/\s+#.*$/, "").replace(/^\s*#.*$/, "");
    if (text.trim() === "") continue;
    const indent = text.length - text.trimStart().length;
    const body = text.trim();
    if (overridesIndent >= 0 && indent <= overridesIndent) overridesIndent = -1;
    if (themeIndent >= 0 && indent <= themeIndent) {
      themeIndent = -1;
      overridesIndent = -1;
    }
    if (themeIndent < 0) {
      if (indent === 0 && /^theme:\s*$/.test(body)) themeIndent = 0;
      continue;
    }
    if (overridesIndent < 0) {
      if (/^overrides:\s*$/.test(body)) overridesIndent = indent;
      continue;
    }
    const entry = /^[\w-]+:\s*["']?([^"'\s#][^"'#]*?)["']?\s*$/.exec(body);
    if (entry?.[1] !== undefined) paths.push(entry[1]);
  }
  return paths;
}

function posix(path: string): string {
  return path.split(sep).join("/");
}

function walk(root: string, skipped: ReadonlySet<string>): string[] {
  const files: string[] = [];
  const visit = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (entry.isDirectory()) {
        if (!skipped.has(entry.name)) visit(join(dir, entry.name));
      } else if (entry.isFile()) {
        files.push(join(dir, entry.name));
      }
    }
  };
  visit(root);
  return files;
}

/** Blanks fenced code blocks and inline code spans of Markdown, keeping line numbers, so documented CSS is not a breach. */
function withoutCode(markdown: string): string {
  let fence: string | undefined;
  return markdown
    .split("\n")
    .map((line) => {
      const marker = /^\s{0,3}(`{3,}|~{3,})/.exec(line)?.[1];
      if (fence === undefined) {
        if (marker === undefined) return line.replace(/`[^`]*`/g, (span) => " ".repeat(span.length));
        fence = marker;
        return "";
      }
      if (marker !== undefined && marker[0] === fence[0] && marker.length >= fence.length) fence = undefined;
      return "";
    })
    .join("\n");
}

function lineOf(text: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index; i++) if (text.charCodeAt(i) === 10) line++;
  return line;
}

/**
 * Checks the source folder of a site against the policy. `site` holds `mizzen.yml`, the pages and
 * any sidecars. Every `theme.overrides` entry with a stylesheet of the same name beside it is one
 * sidecar finding; every other `.css` file is a stylesheet; every `<style>` element and `style`
 * attribute in a page (code samples excluded) is an inline style.
 */
export function checkSitePolicy(site: string, options: SitePolicyOptions = {}): SitePolicyReport {
  const root = resolve(site);
  if (!existsSync(root)) throw new Error(`site policy: no site folder at ${root}`);
  const skipped = new Set([...SKIPPED_FOLDERS, ...(options.ignore ?? [])]);
  const findings: PolicyFinding[] = [];
  const rel = (file: string): string => posix(relative(root, file));

  const sidecars = new Set<string>();
  const config = CONFIG_FILES.map((name) => join(root, name)).find((file) => existsSync(file));
  if (config !== undefined) {
    for (const path of readOverridePaths(readFileSync(config, "utf8"))) {
      const sidecar = resolve(root, path.slice(0, path.length - extname(path).length) + ".css");
      if (!sidecar.startsWith(root + sep) || !existsSync(sidecar) || sidecars.has(sidecar)) continue;
      sidecars.add(sidecar);
      findings.push({
        rule: "override-sidecar",
        file: rel(sidecar),
        message: `${rel(sidecar)} is the CSS sidecar of the theme.overrides entry ${path}`,
      });
    }
  }

  for (const file of walk(root, skipped)) {
    const ext = extname(file).toLowerCase();
    if (ext === ".css") {
      if (!sidecars.has(file)) findings.push({ rule: "stylesheet", file: rel(file), message: `${rel(file)} is a stylesheet the site ships` });
      continue;
    }
    if (!PAGE_EXTENSIONS.has(ext)) continue;
    const source = readFileSync(file, "utf8");
    const text = ext === ".md" || ext === ".mdx" ? withoutCode(source) : source;
    for (const match of text.matchAll(/<style[\s>]/gi)) {
      const line = lineOf(text, match.index);
      findings.push({ rule: "inline-style-element", file: rel(file), line, message: `${rel(file)}:${line} has an inline <style> element` });
    }
    for (const match of text.matchAll(/<[a-z][^<>]*?\sstyle\s*=/gi)) {
      const line = lineOf(text, match.index);
      findings.push({ rule: "inline-style-attribute", file: rel(file), line, message: `${rel(file)}:${line} has an inline style attribute` });
    }
  }

  const lines = findings.length === 0 ? ["site policy: ok"] : [...findings.map((f) => `${f.rule}: ${f.message}`), `site policy: ${findings.length} finding${findings.length === 1 ? "" : "s"}`];
  return { ok: findings.length === 0, findings, lines };
}
