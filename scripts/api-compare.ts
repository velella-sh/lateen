// Compares two API reports and fails on an unannounced breaking change (spec/theme-api/v1.md, rule
// TA-010). A `stable` item of the base report that is missing from the head report, or that lost its
// `stable` level, is breaking. It is allowed only when the base report already carried a deprecation
// record for it (the one-release warning) and a changelog fragment names the item. Additions are never
// breaking.
//
// Usage: node scripts/api-compare.ts --base <report> --head <report> [--fragments <folder>]
// A missing base report is a first report: nothing to compare.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { ApiReport } from "../src/stability.ts";

/** One breaking change that is not announced. */
export interface Violation {
  /** The item id, such as `option:network.footer`. */
  readonly item: string;
  readonly reason: string;
}

/**
 * The unannounced breaking changes from `base` to `head`. `fragments` holds the text of each changelog
 * fragment of the change; an item counts as announced when a fragment contains its id.
 */
export function compareReports(base: ApiReport, head: ApiReport, fragments: readonly string[] = []): Violation[] {
  const now = new Map(head.items.map((item) => [item.id, item]));
  const violations: Violation[] = [];
  for (const item of base.items) {
    if (item.level !== "stable") continue;
    const current = now.get(item.id);
    const change = current === undefined ? "was removed" : current.level !== "stable" ? `lost its stable level (now ${current.level})` : undefined;
    if (change === undefined) continue;
    if (item.deprecated === undefined) {
      violations.push({ item: item.id, reason: `${item.id} ${change} without a deprecation record in the previous report. Deprecate it for one release first.` });
    } else if (!fragments.some((text) => text.includes(item.id))) {
      violations.push({ item: item.id, reason: `${item.id} ${change}, and no changelog fragment in changelog.d names it. Add a fragment that contains "${item.id}".` });
    }
  }
  return violations.sort((a, b) => (a.item < b.item ? -1 : a.item > b.item ? 1 : 0));
}

function argument(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index === -1 ? undefined : process.argv[index + 1];
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]) {
  const basePath = argument("--base");
  const headPath = argument("--head");
  if (basePath === undefined || headPath === undefined) {
    console.error("Usage: node scripts/api-compare.ts --base <report> --head <report> [--fragments <folder>]");
    process.exit(2);
  }
  if (!existsSync(basePath)) {
    console.log(`No API report at ${basePath}: this is the first report, nothing to compare.`);
    process.exit(0);
  }
  const folder = argument("--fragments");
  const fragments = folder !== undefined && existsSync(folder)
    ? readdirSync(folder).filter((name) => name.endsWith(".md")).map((name) => readFileSync(join(folder, name), "utf8"))
    : [];
  const violations = compareReports(
    JSON.parse(readFileSync(basePath, "utf8")) as ApiReport,
    JSON.parse(readFileSync(headPath, "utf8")) as ApiReport,
    fragments,
  );
  if (violations.length > 0) {
    console.error(`The API report has ${violations.length} unannounced breaking change(s):\n  ${violations.map((violation) => violation.reason).join("\n  ")}`);
    process.exit(1);
  }
  console.log("No unannounced breaking change in the API report.");
}
