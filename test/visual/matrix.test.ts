import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { test } from "node:test";
import { expandMatrix, islandComponents, loadMatrix, loadStates } from "../../scripts/test-visual.ts";
import { loadInventory, stateMatrixCases, stateMatrixErrors } from "../../scripts/visual-matrix.ts";
import { ALL_PAGES } from "./fixtures/pages.ts";

const LAYOUT_DIR = new URL("../../layouts/", import.meta.url);

/** The layouts of the theme: one per file in layouts/, except the base shell, plus the blog folder. */
function layoutNames(): string[] {
  return readdirSync(LAYOUT_DIR, { withFileTypes: true })
    .flatMap((entry) => (entry.isFile() && entry.name.endsWith(".ts") ? [entry.name.slice(0, -3)] : entry.isDirectory() && entry.name === "blog" ? ["blog"] : []))
    .filter((name) => name !== "base")
    .sort();
}

const matrix = loadMatrix();
const entries = expandMatrix(matrix);
const layouts = entries.filter((entry) => entry.section === "layout");
const gallery = entries.filter((entry) => entry.section === "gallery");
const print = entries.filter((entry) => entry.section === "print");
const forced = entries.filter((entry) => entry.section === "forced-colors");
const pageByPath = new Map(ALL_PAGES.map((page) => [page.path, page]));

test("the matrix lists every layout in both themes, three languages and three widths", () => {
  const themes = [...new Set(layouts.map((entry) => entry.theme))].sort();
  const widths = [...new Set(layouts.map((entry) => entry.width))].sort((a, b) => a - b);
  const langs = [...new Set(layouts.map((entry) => entry.lang))].sort();
  assert.deepEqual(themes, ["dark", "light"]);
  assert.deepEqual(widths, [375, 768, 1280]);
  assert.deepEqual(langs, ["ar", "en", "fa"]);

  for (const target of matrix.layouts) {
    const cases = layouts.filter((entry) => entry.name === target.name);
    assert.equal(cases.length, matrix.themes.length * Object.keys(matrix.widths).length, target.name);
    for (const theme of matrix.themes) {
      for (const widthName of Object.keys(matrix.widths)) {
        assert.ok(cases.some((entry) => entry.theme === theme && entry.widthName === widthName), `${target.name} ${theme} ${widthName}`);
      }
    }
  }

  const covered = layouts
    .filter((entry) => entry.lang === "en")
    .map((entry) => pageByPath.get(entry.path)?.layout);
  assert.deepEqual([...new Set(covered)].sort(), [...new Set(ALL_PAGES.map((page) => page.layout))].sort());
  assert.ok(layouts.some((entry) => entry.lang === "fa" && entry.dir === "rtl"), "Persian is right to left");
  assert.ok(layouts.some((entry) => entry.lang === "ar" && entry.dir === "rtl"), "Arabic is right to left");
});

test("every layout of the theme has a case, in the default look", () => {
  const shot = new Set(layouts.filter((entry) => entry.fixture === "default").map((entry) => pageByPath.get(entry.path)?.layout));
  const missing = layoutNames().filter((name) => !shot.has(name as never));
  assert.deepEqual(missing, [], `layouts with no case in the matrix: ${missing.join(", ")}`);
});

test("the documentation layouts have right-to-left cases", () => {
  const rtl = new Set(layouts.filter((entry) => entry.dir === "rtl").map((entry) => pageByPath.get(entry.path)?.layout));
  for (const layout of ["doc", "api", "list"]) assert.ok(rtl.has(layout as never), `${layout} has a right-to-left case`);
});

test("the gallery has two widths, three print pages and three forced-colors pages, with the zoom panel open on two", () => {
  assert.deepEqual([...new Set(gallery.map((entry) => entry.widthName))], ["mobile", "desktop"]);
  assert.equal(new Set(gallery.map((entry) => entry.name)).size, 5);
  const still = matrix.gallery.pages.filter((page) => page.open === undefined);
  assert.deepEqual(matrix.gallery.pages.filter((page) => page.open !== undefined).map((page) => page.name), ["gallery-zoom", "gallery-zoom-ar"]);
  assert.equal(gallery.length, matrix.gallery.pages.length * matrix.gallery.widths.length * matrix.themes.length);
  assert.equal(print.length, 3);
  assert.equal(forced.length, 3);
  assert.deepEqual(print.map((entry) => entry.path).sort(), still.map((page) => page.path).sort());
  assert.ok(print.every((entry) => entry.section === "print"));
  assert.ok(forced.every((entry) => entry.section === "forced-colors"));
});

test("every entry names one safe, unique screenshot and a real fixture page", () => {
  const cases = entries.map((entry) => entry.case);
  assert.equal(new Set(cases).size, cases.length);
  for (const entry of entries) {
    assert.match(entry.case, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, entry.case);
    const page = pageByPath.get(entry.path);
    assert.ok(page !== undefined, `${entry.case}: ${entry.path} is a fixture page`);
    assert.equal(entry.lang, page.lang, entry.case);
    assert.equal(entry.dir, page.lang === "en" ? "ltr" : "rtl", entry.case);
  }
  assert.deepEqual(
    new Set(entries.map((entry) => entry.width)).size,
    3,
    "the matrix has three widths",
  );
});

test("the matrix data names valid widths, themes and pages", () => {
  assert.equal(matrix.version, 1);
  assert.deepEqual([...matrix.themes], ["light", "dark"]);
  for (const [name, size] of Object.entries(matrix.widths)) {
    assert.match(name, /^[a-z][a-z0-9-]*$/);
    assert.ok(Number.isInteger(size.width) && size.width > 0, name);
    assert.ok(Number.isInteger(size.height) && size.height > 0, name);
  }
  const targets = [...matrix.layouts, ...matrix.gallery.pages];
  assert.equal(new Set(targets.map((target) => target.name)).size, targets.length);
  // A zoom entry shares its page with the still shot and differs by the panel it opens; a default-look case shares a path with the main fixture's.
  assert.equal(new Set(targets.map((target) => `${target.fixture ?? "main"} ${target.path} ${target.open ?? ""}`)).size, targets.length);
  for (const target of targets) {
    assert.match(target.name, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, target.name);
    assert.ok(target.path.startsWith("/"), target.path);
    assert.equal(target.dir, target.lang === "en" ? "ltr" : "rtl", target.name);
  }
  for (const widthName of matrix.gallery.widths) {
    assert.ok(matrix.widths[widthName] !== undefined, `${widthName} is a matrix width`);
  }
});

test("every interactive component has one unique state case", () => {
  const states = loadStates();
  const cases = stateMatrixCases(states).map((entry) => entry.case);
  assert.equal(new Set(cases).size, cases.length);
  assert.deepEqual(stateMatrixErrors(states, loadInventory(), islandComponents()), []);
});

test("a missing, unknown or duplicated component state is rejected", () => {
  const states = loadStates();
  const inventory = loadInventory();
  const components = islandComponents();
  const first = states.components[0];
  assert.ok(first !== undefined);

  const missing = { ...states, components: states.components.slice(1) };
  assert.ok(stateMatrixErrors(missing, inventory, components).includes(`missing component: ${first.name}`));

  const duplicated = { ...states, components: [...states.components, first] };
  assert.ok(stateMatrixErrors(duplicated, inventory, components).includes(`duplicate component: ${first.name}`));

  const unknown = { ...states, components: [...states.components, { ...first, name: "not-a-component" }] };
  assert.ok(stateMatrixErrors(unknown, inventory, components).includes("unknown component: not-a-component"));

  const state = first.states[0];
  assert.ok(state !== undefined);
  const repeated = {
    ...states,
    components: states.components.map((entry) => (entry.name === first.name ? { ...entry, states: [state, state] } : entry)),
  };
  const errors = stateMatrixErrors(repeated, inventory, components);
  assert.ok(errors.includes(`${first.name}: duplicate state: ${state}`));
  assert.ok(errors.includes(`duplicate case: ${first.name}-${state}`));
});
