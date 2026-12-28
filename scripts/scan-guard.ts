// Guards the theme's render paths against new per-page full-site scans. A `site.pages.find/filter/
// some` or `collection.records.find/filter/some` inside a page render walks the whole model again for
// every page, which is what made a large consumer site quadratic. The checked-in baseline keeps
// the existing sites visible so a new one fails and a removed one ratchets the list down.
// Usage: node scripts/scan-guard.ts [--write]
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

export const root = fileURLToPath(new URL("../", import.meta.url));
export const baselinePath = join(root, "fixtures/performance/render-scans.json");
const SCANNED_DIRS = ["layouts", "chrome", "components", "src"] as const;

/** A scan over the whole site page list or a collection's whole record list. */
export interface ScanFinding {
  readonly file: string;
  readonly line: number;
  readonly call: string;
  readonly reason?: string;
}

/** One baseline entry: a file and call, with how many occurrences are still permitted. */
export interface ScanBaselineEntry {
  readonly file: string;
  readonly call: string;
  readonly count: number;
  readonly reason: string;
}

export interface ScanBaseline {
  readonly note?: string;
  readonly entries: readonly ScanBaselineEntry[];
}

const SCAN =
  /\.(pages|records)\s*\??\.\s*(find|filter|some|every|map|flatMap|includes|reduce|forEach|findIndex|findLastIndex|findLast)\s*\(/g;
const LOOP = /\bfor\s*\([^)]*\bof\s+[^)]*\.(pages|records)\b/g;
const BROWSER_ENTRY = /(?:^|\/)(?:client|boot|island)\.ts$/;

function scanMatches(masked: string): { index: number; call: string }[] {
  const found: { index: number; call: string }[] = [];
  for (const match of masked.matchAll(SCAN)) {
    found.push({ index: match.index ?? 0, call: `.${match[1]}.${match[2]}(` });
  }
  for (const match of masked.matchAll(LOOP)) {
    found.push({ index: match.index ?? 0, call: `.${match[1]}.for...of` });
  }
  return found.sort((a, b) => a.index - b.index);
}

/** The normalized scan calls in already-masked code, in source order. */
export function scanCalls(masked: string): string[] {
  return scanMatches(masked).map((match) => match.call);
}

function maskRange(source: string, start: number, stopAtBrace: boolean): { text: string; index: number } {
  let out = "";
  let i = start;
  // The last significant token: a word, a single punctuator, or "value" after a literal/operand.
  let last = "";
  let word = "";
  let wordPrev = "";
  let depth = 0;
  const regexAfter = /^[([{=,:;!&|?+\-*%<>~^]$/;
  const regexWord = new Set(["return", "case", "throw", "typeof", "void", "delete", "in", "of", "else", "do", "yield", "await", "new"]);
  const isWordChar = (ch: string): boolean => /[A-Za-z0-9_$]/.test(ch);
  const flushWord = (): void => {
    if (word !== "") {
      last = wordPrev === "." || wordPrev === "?" ? "value" : word;
      word = "";
      wordPrev = "";
    }
  };
  while (i < source.length) {
    const ch = source[i] ?? "";
    const next = source[i + 1] ?? "";
    if (stopAtBrace && ch === "}" && depth === 0) return { text: out, index: i };
    if (word !== "" && !isWordChar(ch)) flushWord();
    if ((ch === "+" || ch === "-") && next === ch) {
      out += `${ch}${next}`;
      last = "value";
      i += 2;
      continue;
    }
    if (ch === "/" && next === "/") {
      while (i < source.length && source[i] !== "\n") {
        out += " ";
        i += 1;
      }
      continue;
    }
    if (ch === "/" && next === "*") {
      out += "  ";
      i += 2;
      while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) {
        out += source[i] === "\n" ? "\n" : " ";
        i += 1;
      }
      if (i < source.length) {
        out += "  ";
        i += 2;
      }
      continue;
    }
    if (ch === "/" && (last === "" || regexAfter.test(last) || regexWord.has(last))) {
      out += " ";
      i += 1;
      let inClass = false;
      while (i < source.length) {
        const current = source[i] ?? "";
        if (current === "\\") {
          out += "  ";
          i += 2;
          continue;
        }
        if (current === "[") inClass = true;
        else if (current === "]") inClass = false;
        out += current === "\n" ? "\n" : " ";
        i += 1;
        if (current === "/" && !inClass) break;
      }
      while (i < source.length && /[a-z]/i.test(source[i] ?? "")) {
        out += " ";
        i += 1;
      }
      last = "value";
      continue;
    }
    if (ch === "`") {
      out += " ";
      i += 1;
      while (i < source.length) {
        const current = source[i] ?? "";
        if (current === "\\") {
          if (source[i + 1] === "\n") out += " \n";
          else out += "  ";
          i += 2;
          continue;
        }
        if (current === "`") {
          out += " ";
          i += 1;
          break;
        }
        if (current === "$" && source[i + 1] === "{") {
          out += "  ";
          i += 2;
          const inner = maskRange(source, i, true);
          out += inner.text;
          i = inner.index;
          if (source[i] === "}") {
            out += "}";
            i += 1;
          }
          continue;
        }
        out += current === "\n" ? "\n" : " ";
        i += 1;
      }
      last = "value";
      word = "";
      wordPrev = "";
      continue;
    }
    if (ch === "'" || ch === '"') {
      const quote = ch;
      out += " ";
      i += 1;
      while (i < source.length) {
        const current = source[i] ?? "";
        if (current === "\\") {
          if (source[i + 1] === "\n") out += " \n";
          else out += "  ";
          i += 2;
          continue;
        }
        if (current === quote) {
          out += " ";
          i += 1;
          break;
        }
        out += current === "\n" ? "\n" : " ";
        i += 1;
      }
      last = "value";
      continue;
    }
    if (stopAtBrace && ch === "{") depth += 1;
    else if (stopAtBrace && ch === "}" && depth > 0) depth -= 1;
    out += ch;
    if (isWordChar(ch)) {
      if (word === "") wordPrev = last;
      word += ch;
    } else if (!/\s/.test(ch)) last = ch;
    i += 1;
  }
  return { text: out, index: i };
}

/** Replaces comments, strings, and regex literals with spaces, keeping newlines so line numbers survive. */
export function maskNonCode(source: string): string {
  return maskRange(source, 0, false).text;
}

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path, out);
    else if (entry.name.endsWith(".ts") && !BROWSER_ENTRY.test(entry.name)) out.push(path);
  }
  return out;
}

/** Every whole-list scan in the theme's render source files, in file and line order. */
export function scanRenderSources(repo: string = root): ScanFinding[] {
  const findings: ScanFinding[] = [];
  const files = SCANNED_DIRS.flatMap((dir) => walk(join(repo, dir))).sort();
  for (const file of files) {
    const rel = relative(repo, file).split("\\").join("/");
    const source = readFileSync(file, "utf8");
    const masked = maskNonCode(source);
    for (const match of scanMatches(masked)) {
      const line = masked.slice(0, match.index).split("\n").length;
      findings.push({ file: rel, line, call: match.call });
    }
  }
  return findings;
}

/** The baseline a finding list produces, preserving the reasons of entries that already exist. */
export function baselineOf(findings: readonly ScanFinding[], previous: ScanBaseline = { entries: [] }): ScanBaseline {
  const reasons = new Map(previous.entries.map((entry) => [`${entry.file}\0${entry.call}`, entry.reason]));
  const counts = new Map<string, { file: string; call: string; count: number }>();
  for (const finding of findings) {
    const key = `${finding.file}\0${finding.call}`;
    const entry = counts.get(key);
    if (entry === undefined) counts.set(key, { file: finding.file, call: finding.call, count: 1 });
    else entry.count += 1;
  }
  const entries = [...counts.values()]
    .map((entry) => ({
      ...entry,
      reason:
        reasons.get(`${entry.file}\0${entry.call}`) ??
        "Existing scan; indexed by the large-site render benchmark and removed when the path is indexed.",
    }))
    .sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.call < b.call ? -1 : a.call > b.call ? 1 : 0));
  return { note: "Existing whole-list scans in render paths. A new count fails test/render-scan-guard.test.ts.", entries };
}

/** Why the current findings differ from the checked-in baseline; an empty list is a pass. */
export function compareScans(findings: readonly ScanFinding[], baseline: ScanBaseline): string[] {
  const allowed = new Map(baseline.entries.map((entry) => [`${entry.file}\0${entry.call}`, entry]));
  const counts = new Map<string, { entry: { file: string; call: string }; count: number }>();
  for (const finding of findings) {
    const key = `${finding.file}\0${finding.call}`;
    const current = counts.get(key);
    if (current === undefined) counts.set(key, { entry: finding, count: 1 });
    else current.count += 1;
  }
  const problems: string[] = [];
  for (const [key, { entry, count }] of counts) {
    const expected = allowed.get(key);
    if (expected === undefined) {
      const lines = findings.filter((finding) => `${finding.file}\0${finding.call}` === key).map((finding) => finding.line);
      problems.push(`${entry.file}: new ${entry.call} at line${lines.length === 1 ? "" : "s"} ${lines.join(", ")}; index the lookup instead of adding a full-list scan`);
    } else if (count > expected.count) {
      problems.push(`${entry.file}: ${entry.call} now appears ${count} times, the baseline allows ${expected.count}; index the lookup`);
    } else if (count < expected.count) {
      problems.push(`${entry.file}: ${entry.call} appears ${count} times, the baseline lists ${expected.count}; run \`node scripts/scan-guard.ts --write\` to ratchet it down`);
    }
  }
  for (const [key, entry] of allowed) {
    if (!counts.has(key)) {
      problems.push(`${entry.file}: baseline ${entry.call} is gone; run \`node scripts/scan-guard.ts --write\` to remove it`);
    }
  }
  return problems.sort();
}

export function loadBaseline(file: string = baselinePath): ScanBaseline {
  if (!existsSync(file)) return { entries: [] };
  return JSON.parse(readFileSync(file, "utf8")) as ScanBaseline;
}

export function main(argv = process.argv.slice(2)): void {
  const findings = scanRenderSources();
  const previous = loadBaseline();
  if (argv.includes("--write")) {
    writeFileSync(baselinePath, `${JSON.stringify(baselineOf(findings, previous), null, 2)}\n`);
    console.log(`wrote ${relative(root, baselinePath)} (${findings.length} scan(s))`);
    return;
  }
  const problems = compareScans(findings, previous);
  if (problems.length > 0) {
    console.error(`FAIL: ${problems.length} render scan problem(s):`);
    for (const problem of problems) console.error(`- ${problem}`);
    process.exitCode = 1;
    return;
  }
  console.log(`OK: ${findings.length} existing render scan(s) match the baseline; no new full-list scan`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(`FAIL: ${(error as Error).message}`);
    process.exitCode = 1;
  }
}
