import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { buildReport, formatReport, propNames, readLevels } from "../scripts/api-report.ts";
import { rmSync, tempTree, themeFixture } from "./helpers/api-fixture.ts";

const LEVELS = { stable: ["component:alpha", "option:known"], internal: ["chrome:bar"] };

test("the inventory lists every kind of public item from the code, sorted", () => {
  const root = tempTree(themeFixture());
  try {
    const report = buildReport(root, [], LEVELS);
    assert.deepEqual(
      report.items.map((item) => item.id),
      [
        "chrome:bar",
        "component:alpha",
        "css-property:--color-x",
        "export:.",
        "layout:main",
        "option:known",
        "option:known.child",
        "prop:alpha.label",
        "prop:alpha.nested",
        "prop:alpha.run",
        "prop:alpha.size",
      ],
    );
    assert.equal(report.items.find((item) => item.id === "component:alpha")?.overridable, true);
    assert.equal(report.items.find((item) => item.id === "chrome:bar")?.overridable, undefined);
  } finally {
    rmSync(root, { recursive: true });
  }
});

test("a fake component and a fake option are experimental until the level map names them", () => {
  const root = tempTree(
    themeFixture({
      "components/ghost/index.ts": "export type GhostProps = { spooky?: boolean };\n",
      "schema/options.schema.json": JSON.stringify({ properties: { known: { properties: { child: {} } }, ghostOption: {} } }),
    }),
  );
  try {
    const items = new Map(buildReport(root, [], LEVELS).items.map((item) => [item.id, item]));
    assert.equal(items.get("component:ghost")?.level, "experimental");
    assert.equal(items.get("option:ghostOption")?.level, "experimental");
    assert.equal(items.get("prop:ghost.spooky")?.level, "experimental");
    assert.equal(items.get("component:alpha")?.level, "stable");
    assert.equal(items.get("chrome:bar")?.level, "internal");
  } finally {
    rmSync(root, { recursive: true });
  }
});

test("a prop takes its component's level unless the map names it", () => {
  const root = tempTree(themeFixture());
  try {
    const items = new Map(buildReport(root, [], { stable: ["component:alpha"], internal: ["prop:alpha.run"] }).items.map((item) => [item.id, item]));
    assert.equal(items.get("prop:alpha.label")?.level, "stable");
    assert.equal(items.get("prop:alpha.run")?.level, "internal");
  } finally {
    rmSync(root, { recursive: true });
  }
});

test("option paths descend through oneOf variants", () => {
  const root = tempTree(
    themeFixture({ "schema/options.schema.json": JSON.stringify({ properties: { brand: { oneOf: [{ type: "string" }, { properties: { light: {}, dark: {} } }] } } }) }),
  );
  try {
    const ids = buildReport(root, [], LEVELS).items.filter((item) => item.kind === "option").map((item) => item.id);
    assert.deepEqual(ids, ["option:brand", "option:brand.dark", "option:brand.light"]);
  } finally {
    rmSync(root, { recursive: true });
  }
});

test("propNames reads top-level members and skips nested ones, comments and function types", () => {
  const source = [
    "export interface FooProps extends Base {",
    "  a: string; // b: no",
    "  /* c: no */",
    "  readonly d?: number,",
    '  "e-f": boolean;',
    "  g: { h: string };",
    "  i: (x: number) => void;",
    "}",
    "export type Other = { zzz: string };",
  ].join("\n");
  assert.deepEqual(propNames(source).sort(), ["a", "d", "e-f", "g", "i"]);
});

test("the printed report is stable: the same tree gives the same bytes", () => {
  const root = tempTree(themeFixture());
  try {
    assert.equal(formatReport(buildReport(root, [], LEVELS)), formatReport(buildReport(root, [], LEVELS)));
    assert.doesNotThrow(() => JSON.parse(formatReport(buildReport(root, [], LEVELS))));
  } finally {
    rmSync(root, { recursive: true });
  }
});

test("the real level map names only ids the real inventory has, once each", () => {
  const root = new URL("../", import.meta.url).pathname;
  const levels = readLevels(root);
  const all = [...levels.stable, ...levels.internal];
  assert.equal(new Set(all).size, all.length, "an id is in the level map twice");
  const ids = new Set(buildReport(root).items.map((item) => item.id));
  assert.deepEqual(all.filter((id) => !ids.has(id)), []);
  assert.ok(readFileSync(new URL("../api/levels.json", import.meta.url), "utf8").endsWith("\n"));
});
