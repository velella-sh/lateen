import { isRecord, textOf } from "./guards.ts";
import { safeHref } from "./url.ts";

export const SOURCES = ["material", "nextra"] as const;
export const STATUSES = ["automatic", "manual", "gap", "unknown"] as const;
export type MigrationSource = typeof SOURCES[number];
export type MigrationStatus = typeof STATUSES[number];
const ACCURACY_RANK = { full: 0, approximate: 1, manual: 2 } as const;
type Accuracy = keyof typeof ACCURACY_RANK;

export interface MigrationEntry {
  readonly id: string;
  readonly source: MigrationSource;
  readonly name: string;
  readonly status: MigrationStatus;
  readonly upstream: string | undefined;
  readonly alternative: string | undefined;
  readonly reason: string | undefined;
  readonly evidence: boolean;
}

export function isReviewDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
}

/** Read only the parts of the official Mizzen .mizzen-import.json used by the view. */
function fileAccuracy(file: Record<string, unknown>): Accuracy | undefined {
  if (!Array.isArray(file.blocks) || file.blocks.length === 0) return undefined;
  let worst: Accuracy = "full";
  for (const block of file.blocks) {
    if (!isRecord(block) || (block.status !== "full" && block.status !== "approximate" && block.status !== "manual")) return undefined;
    if (ACCURACY_RANK[block.status] > ACCURACY_RANK[worst]) worst = block.status;
  }
  return worst === file.status ? worst : undefined;
}

function accuracyByFile(report: unknown): ReadonlyMap<string, Accuracy | undefined> {
  const map = new Map<string, Accuracy | undefined>();
  if (!isRecord(report) || report.version !== 1 || !Array.isArray(report.files) ||
      !isRecord(report.accuracy) || !Array.isArray(report.accuracy.files)) return map;
  const destinations = new Map<string, unknown>();
  for (const file of report.files) {
    if (!isRecord(file) || typeof file.source !== "string" || file.kind !== "content") continue;
    destinations.set(file.source, destinations.has(file.source) ? undefined : textOf(file.destination));
  }
  for (const file of report.accuracy.files) {
    if (!isRecord(file) || typeof file.source !== "string") continue;
    const destination = destinations.get(file.source);
    const matches = destination !== undefined && destination === file.destination;
    map.set(file.source, !map.has(file.source) && matches ? fileAccuracy(file) : undefined);
  }
  return map;
}

export function migrationReport(inventory: unknown, reports: Readonly<Record<MigrationSource, unknown>>, snapshot: unknown) {
  if (!isRecord(inventory) || inventory.schema !== 1 || !Array.isArray(inventory.rows) || inventory.rows.length === 0) return undefined;
  const accuracy = { material: accuracyByFile(reports.material), nextra: accuracyByFile(reports.nextra) };
  const entries: MigrationEntry[] = [];
  const ids = new Set<string>();
  const counts: Record<MigrationStatus, number> = { automatic: 0, manual: 0, gap: 0, unknown: 0 };
  for (const row of inventory.rows) {
    if (!isRecord(row) || (row.from !== "material" && row.from !== "nextra") || typeof row.id !== "string" ||
        !/^[a-z0-9]+(?:-[a-z0-9]+)+$/.test(row.id) || !row.id.startsWith(`${row.from}-`) || ids.has(row.id)) return undefined;
    const name = textOf(row.name);
    if (name === undefined) return undefined;
    ids.add(row.id);
    const path = row.from === "material" ? `docs/${row.id}.md` : `pages/${row.id}.mdx`;
    const result = isReviewDate(snapshot) && isReviewDate(row.readOn) && snapshot >= row.readOn
      ? accuracy[row.from].get(path) : undefined;
    const alternative = isRecord(row.lateen) ? safeHref(row.see) ?? safeHref(row.lateen.page) : undefined;
    let status: MigrationStatus = "unknown";
    if (row.decision === "not-planned") status = "gap";
    else if ((row.decision === "map" || row.decision === "build") && alternative !== undefined && result !== undefined) {
      status = row.importer === true && result === "full" ? "automatic" : "manual";
    }
    counts[status]++;
    entries.push({ id: row.id, source: row.from, name, status, upstream: safeHref(row.url), alternative,
      reason: textOf(row.reason), evidence: result !== undefined });
  }
  entries.sort((a, b) => STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status));
  return { entries, counts };
}
