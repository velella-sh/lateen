// The gap list: every row of site/_data/migration.json has a source URL, a read date and a decision, and no
// `build` row lacks an issue in epic #1274 or a component folder.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { load } from "../scripts/migration-pages.ts";

const data = load();
const BUILT = new Map([["icon", 1443], ["button", 1444], ["abbr", 1445], ["bleed", 1446]]);

test("every row has a source URL, a read date and a decision", () => {
  assert.ok(data.rows.length > 0);
  const ids = new Set<string>();
  for (const row of data.rows) {
    assert.ok(!ids.has(row.id), `${row.id} repeats`);
    ids.add(row.id);
    assert.match(row.url, /^https:\/\//, row.id);
    assert.match(row.readOn, /^\d{4}-\d{2}-\d{2}$/, row.id);
    assert.ok(["build", "map", "not-planned"].includes(row.decision), row.id);
    assert.ok(row.id.startsWith(`${row.from}-`), row.id);
  }
});

test("a not-planned row says why; a map or build row names its Lateen syntax and a rendered example or a page", () => {
  for (const row of data.rows) {
    if (row.decision === "not-planned") {
      assert.ok((row.reason ?? "").length > 10, `${row.id} has no reason`);
      assert.equal(row.lateen, undefined, row.id);
    } else {
      assert.ok(row.lateen, `${row.id} has no Lateen equivalent`);
      assert.ok(row.example !== undefined || row.see !== undefined, `${row.id} shows no example`);
    }
  }
});

test("the four proposed components are all decided as build, each with an issue in the epic and a folder", () => {
  const built = data.rows.filter((row) => row.decision === "build");
  assert.deepEqual(new Set(built.map((row) => row.lateen!.component)), new Set(BUILT.keys()));
  for (const row of built) {
    assert.equal(row.issue, BUILT.get(row.lateen!.component), row.id);
    assert.ok(existsSync(new URL(`../components/${row.lateen!.component}/index.ts`, import.meta.url)), row.id);
  }
});

test("both competitors are covered and the importer facts are stated", () => {
  for (const from of ["material", "nextra"] as const) {
    assert.ok(data.rows.some((row) => row.from === from), from);
    assert.ok(data.importer[from].length > 0);
  }
  assert.ok(data.rows.some((row) => row.importer === true && row.from === "material"));
});
