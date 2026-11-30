import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToString } from "preact-render-to-string";
import type { ComponentProps, Page, Site } from "@velella/mizzen/contracts";
import progress, { OPTIONS, directive, numberOf, percentOf } from "../components/progress/index.ts";

const config = {
  base: "",
  theme: { options: { status: { values: { shipped: { tone: "positive" }, pending: { tone: "caution" } } } } },
};
const collections = {
  tasks: {
    records: [
      { id: "a", fields: { name: "Alpha", done: 3, total: 4, status: "shipped" } },
      { id: "b", fields: { name: "Beta", done: 1, total: 8, status: "pending" } },
      { id: "c", fields: { name: "Gamma", done: 2, total: 2, status: "shipped" } },
    ],
  },
};
const site = { config, nav: {}, data: {}, pages: [], collections } as unknown as Site;
const page = { lang: "en", url: "/p/", frontMatter: {} } as unknown as Page;

function render(props: Record<string, unknown>, lang = "en"): string {
  const input = { props, page: { ...page, lang }, site, html: "" } as unknown as ComponentProps;
  return renderToString(progress(input) as never);
}

test("the directive and its options", () => {
  assert.equal(directive, "progress");
  assert.deepEqual([...OPTIONS].sort(), ["from", "group", "label", "max", "segments", "value"]);
});

test("a simple meter states its number as text and draws a native progress element", () => {
  const out = render({ value: "6", max: "10", label: "Pages moved" });
  assert.match(out, /<progress[^>]*value="6"[^>]*max="10"/);
  assert.match(out, /aria-label="Pages moved"/);
  assert.match(out, /Pages moved/);
  assert.match(out, /6 of 10/);
  assert.match(out, /\(60%\)/);
});

test("max defaults to 100 and a value over the total still shows its real number", () => {
  assert.match(render({ value: "40" }), /40 of 100/);
  const over = render({ value: "12", max: "10" });
  assert.match(over, /12 of 10/);
  assert.match(over, /value="10"/);
  assert.match(over, /\(100%\)/);
});

test("a value that is not a number, or no setup, is a visible note", () => {
  assert.match(render({ value: "lots" }), /class="progress-error" role="note"[^>]*>&quot;lots&quot; in &quot;value&quot; is not a number/);
  assert.match(render({}), /role="note"[^>]*>progress needs a number/);
  assert.match(render({ value: "1", max: "0" }), /is not a number/);
});

test("segments are listed as text and drawn in a decorative track, with a patterned rest", () => {
  const segments = JSON.stringify([
    { label: "Done", value: 6, status: "shipped" },
    { label: "In review", value: 2, status: "pending" },
  ]);
  const out = render({ segments, max: "10", label: "Checklist" });
  assert.match(out, /role="group" aria-label="Checklist"/);
  assert.match(out, /class="progress-track" aria-hidden="true"/);
  assert.match(out, /progress-seg-positive/);
  assert.match(out, /progress-seg-caution/);
  assert.match(out, /data-pattern="solid"/);
  assert.match(out, /data-pattern="hatch"/);
  assert.match(out, /data-pattern="empty"/);
  assert.match(out, /Done<\/span> <span class="progress-legend-value">6 \(60%\)/);
  assert.match(out, /Remaining<\/span> <span class="progress-legend-value">2 \(20%\)/);
  assert.match(out, /10 in total/);
});

test("segments that exceed the total, or are not a list, are a visible note", () => {
  assert.match(render({ segments: JSON.stringify([{ label: "A", value: 8 }]), max: "5" }), /add up to 8/);
  assert.match(render({ segments: "nope" }), /must be a JSON list/);
});

test("from reads one meter per record, naming the fields", () => {
  const out = render({ from: "tasks", value: "done", max: "total", label: "name" });
  assert.equal([...out.matchAll(/<progress /g)].length, 3);
  assert.match(out, /Alpha/);
  assert.match(out, /3 of 4/);
  assert.match(out, /\(75%\)/);
});

test("from with group counts records into segments", () => {
  const out = render({ from: "tasks", group: "status", label: "Tasks" });
  assert.match(out, /shipped<\/span> <span class="progress-legend-value">2 \(67%\)/);
  assert.match(out, /pending<\/span> <span class="progress-legend-value">1 \(33%\)/);
  assert.doesNotMatch(out, /Remaining/);
});

test("an unknown collection or field is a visible note", () => {
  assert.match(render({ from: "nope", value: "x" }), /no collection named &quot;nope&quot;/);
  assert.match(render({ from: "tasks", value: "missing" }), /No field named &quot;missing&quot;/);
});

test("numbers and shares", () => {
  assert.equal(numberOf("3.5"), 3.5);
  assert.equal(numberOf(""), undefined);
  assert.equal(numberOf("x"), undefined);
  assert.equal(percentOf(1, 3), 33);
  assert.equal(percentOf(5, 0), 0);
  assert.equal(percentOf(20, 10), 100);
});

test("a Persian page gets Persian digits, and the strings come from the catalog", () => {
  const out = render({ value: "6", max: "10" }, "fa");
  assert.match(out, /۶ از ۱۰/);
});
