// The tree over linked results: a record's `tree` becomes nested disclosures, from data alone.
import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import type { Strings, ToolDocument } from "../components/tool-island/contract.ts";
import { drawResult, type DrawnResult } from "../components/tool-island/result.ts";
import { nodeOf } from "../components/tool-island/tree.ts";

const strings = { result_heading: "Result", summary: "Summary", link: "Open source", tree: "Tree" } as unknown as Strings;

function draw(records: DrawnResult["records"]) {
  const dom = new JSDOM("<!doctype html><div id=t hidden></div>");
  const target = dom.window.document.getElementById("t") as unknown as HTMLElement;
  drawResult(dom.window.document as unknown as ToolDocument, target as never, { status: "ok", message: "m", records }, strings, () => undefined, { lang: "en", now: new Date(2026, 0, 15), announce: () => {} });
  const open = (details: Element) => details.dispatchEvent(new dom.window.Event("toggle"));
  const labels = () => [...target.querySelectorAll(".tool-island-tree .tool-island-state")].map((n) => `${n.textContent}/${n.getAttribute("data-tone")}`);
  return { target, open, labels };
}

const records = [
  { name: "root", tree: { label: "root 1", children: [1, 9] } },
  { name: "a", tree: { label: "a 1", note: "Quiet", tone: "warning", children: [2] } },
  { name: "b", tree: { label: "b 1", children: [1] } },
];

test("the root starts open, a branch is built once when it opens, and a cycle ends in a leaf", () => {
  const t = draw(records);
  assert.equal(t.target.querySelector(".tool-island-tree")?.getAttribute("aria-label"), "Tree");
  assert.deepEqual(t.labels(), ["root 1/none", "a 1/warning"]);
  assert.equal(t.target.querySelector(".tool-island-tree-note")?.textContent, "Quiet");
  const a = t.target.querySelectorAll("details")[1]!;
  t.open(a);
  t.open(a);
  assert.deepEqual(t.labels(), ["root 1/none", "a 1/warning", "b 1/none"]);
  t.open(t.target.querySelectorAll("details")[2]!);
  assert.deepEqual(t.labels().slice(3), ["a 1/warning"]);
  assert.equal(t.target.querySelectorAll("details").length, 3, "the repeated ancestor has no branch");
});

test("the table lists every record without the tree column, and another `tree` value stays text", () => {
  assert.deepEqual([...draw(records).target.querySelectorAll("th")].map((th) => th.textContent), ["name"]);
  for (const bad of [null, "oak", {}, { label: "" }, { label: "x", children: ["1"] }]) assert.equal(nodeOf(bad), undefined);
  const other = draw([{ tree: "oak" }]);
  assert.equal(other.target.querySelector(".tool-island-tree"), null);
  assert.equal(other.target.querySelector("td")?.textContent, "oak");
});
