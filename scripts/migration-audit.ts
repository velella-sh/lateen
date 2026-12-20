// Capture a reproducible example and Mizzen importer report for every inventory entry.
// Usage: node scripts/migration-audit.ts [--check]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { load, root, type Row } from "./migration-pages.ts";
import { migrationReport, SOURCES } from "../src/migration-report.ts";

export const snapshot = "2026-12-20";
const check = process.argv.includes("--check");
const reviewed = new Map([
  ["material-admonitions", ":::warning"],
  ["material-content-tabs", ":::tabs"],
  ["nextra-callout", ":::warning"],
]);

function read(path: string): string {
  return readFileSync(path, "utf8");
}

function publish(path: string, content: string): void {
  const file = join(root, "site", path);
  if (check) assert.equal(read(file), content, `${path}: regenerate with node scripts/migration-audit.ts`);
  else {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
}

function fence(content: string, language = "text"): string {
  const ticks = "`".repeat(Math.max(2, ...Array.from(content.matchAll(/`+/g), ([match]) => match.length)) + 1);
  return `${ticks}${language}\n${content.trimEnd()}\n${ticks}`;
}

function render(row: Row, before: string, after: string, accuracy: unknown): string {
  const automatic = row.importer === true;
  const equivalent = row.see ?? row.lateen?.page;
  const lines = [`## ${row.name}`, `### Before {#${row.id}-before}`, `[Upstream reference](${row.url})`, fence(before, "markdown")];
  if (equivalent !== undefined && row.lateen !== undefined) {
    lines.push(`### After {#${row.id}-after}`, automatic ? "Recorded Mizzen output:" : "Apply this Lateen equivalent by hand:",
      fence(automatic ? after : row.example ?? row.lateen.syntax, "markdown"), `[Lateen example or guide](${equivalent})`);
  }
  lines.push(`### Accuracy report {#${row.id}-accuracy}`, fence(JSON.stringify(accuracy, null, 2), "json"));
  if (!automatic) lines.push("The following is the raw importer output; a `full` file rating alone does not verify that the feature works in Lateen.", fence(after, "markdown"));
  return lines.join("\n\n");
}

function capture(): void {
  const inventory = load();
  const corpus = JSON.parse(read(join(root, "fixtures/migration-report-page/corpus.json"))) as Record<string, string>;
  assert.deepEqual(Object.keys(corpus).sort(), inventory.rows.map((row) => row.id).sort());
  const manifest = fileURLToPath(import.meta.resolve("@velella/mizzen/package.json"));
  const { version, bin } = JSON.parse(read(manifest)) as { version: string; bin: { mizzen: string } };
  const dir = mkdtempSync(join(tmpdir(), "lateen-migration-audit-"));
  const reports: Record<string, unknown> = {};
  try {
    for (const source of SOURCES) {
      const material = source === "material";
      const project = join(dir, source);
      const output = join(dir, `${source}-out`);
      const inputPath = (id: string) => material ? `docs/${id}.md` : `pages/${id}.mdx`;
      const rows = inventory.rows.filter((row) => row.from === source);
      mkdirSync(join(project, material ? "docs" : "pages"), { recursive: true });
      if (material) writeFileSync(join(project, "mkdocs.yml"), "site_name: Migration coverage\ntheme: material\nmarkdown_extensions:\n  - admonition\n  - pymdownx.tabbed\n");
      for (const row of rows) writeFileSync(join(project, inputPath(row.id)), `# ${row.name}\n\n${corpus[row.id]}\n`);
      execFileSync(process.execPath, [join(dirname(manifest), bin.mizzen), "import", material ? "mkdocs" : "nextra", project, "--out", output]);
      const raw = read(join(output, ".mizzen-import.json"));
      const report = JSON.parse(raw) as { accuracy: { files: { source: string; destination?: string; status: string }[] } };
      reports[source] = report;
      const path = `migrate/evidence/${snapshot}/${source}`;
      const sections = rows.map((row) => {
        const file = report.accuracy.files.find((entry) => entry.source === inputPath(row.id));
        assert.ok(file?.destination, `${row.id}: missing importer output`);
        const after = read(join(output, file.destination));
        const marker = reviewed.get(row.id);
        assert.equal(row.importer === true, marker !== undefined, row.id);
        if (marker !== undefined) {
          assert.equal(file.status, "full", row.id);
          assert.ok(after.includes(marker) && !after.includes(corpus[row.id]!), `${row.id}: expected a verified rewrite`);
        }
        return render(row, read(join(project, file.source)), after, file);
      });
      publish(`_data/migration-audit/${snapshot}/${source}.json`, JSON.stringify(report) + "\n");
      publish(`${path}.md`, [
        ["---", `title: ${inventory.sources[source].name} migration evidence`, `permalink: /${path}/`, "toc: false", "---"].join("\n"),
        "<!-- Generated by scripts/migration-audit.ts. -->",
        `Recorded on ${snapshot} with Mizzen ${version}. These are focused examples adapted from the upstream reference, not a claim about every variant of each feature.`,
        "[Back to migration coverage](/migrate/coverage/)", ...sections,
      ].join("\n\n") + "\n");
    }
    const result = migrationReport(inventory, { material: reports.material, nextra: reports.nextra }, snapshot);
    assert.ok(result);
    assert.equal(result.counts.unknown, 0);
    assert.equal(result.counts.automatic, reviewed.size);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) capture();
