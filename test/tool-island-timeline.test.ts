// The time slider over dated results: a record's `timeline` becomes a state column, a month range and
// counts, from data alone.
import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import type { Strings, ToolDocument } from "../components/tool-island/contract.ts";
import { drawResult, type DrawnResult } from "../components/tool-island/result.ts";
import { stateAt, statesOf } from "../components/tool-island/timeline.ts";

const strings = { result_heading: "Result", summary: "Summary", link: "Open source", month: "Month", month_counts: "Counts", state: "State" } as unknown as Strings;

function draw(records: DrawnResult["records"], groups?: DrawnResult["groups"]) {
  const dom = new JSDOM("<!doctype html><div id=t hidden></div>");
  const target = dom.window.document.getElementById("t") as unknown as HTMLElement;
  const said: string[] = [];
  drawResult(dom.window.document as unknown as ToolDocument, target as never, { status: "ok", message: "m", records, ...(groups === undefined ? {} : { groups }) }, strings, () => undefined, {
    lang: "en",
    now: new Date(2026, 0, 15),
    announce: (message) => said.push(message),
  });
  const slider = target.querySelector<HTMLInputElement>("input[type=range]");
  const move = (year: number, month: number, type = "input") => {
    slider!.value = String(year * 12 + month - 1);
    slider!.dispatchEvent(new dom.window.Event(type));
  };
  const states = () => [...target.querySelectorAll("td.tool-island-state")].map((td) => `${td.textContent}/${td.getAttribute("data-tone")}`);
  const counts = () => [...target.querySelectorAll(".tool-island-timeline .stat")].map((li) => `${li.querySelector(".stat-label")!.textContent} ${li.querySelector(".stat-value")!.textContent}`);
  return { target, slider, move, states, counts, said };
}

const records = [
  { name: "a", timeline: [{ label: "Supported", tone: "ok" }, { from: "2025-03", label: "Quiet", tone: "warning" }, { from: "2026-06-30", label: "Ended", tone: "danger" }] },
  { name: "b", timeline: [{ label: "No data" }] },
];

test("the state in a month is the latest started entry, and a bad value is not a timeline", () => {
  const states = statesOf(records[0]!.timeline)!;
  assert.equal(stateAt(states, 2025 * 12 + 1)?.label, "Supported");
  assert.equal(stateAt(states, 2025 * 12 + 2)?.label, "Quiet");
  assert.equal(stateAt(statesOf([{ from: "2025-01", label: "x" }])!, 2024 * 12), undefined);
  for (const bad of [null, "x", [], [{}], [{ label: "" }], [{ label: "x", from: "2025-13" }], [{ label: "x", from: 2025 }]]) assert.equal(statesOf(bad), undefined);
});

test("the slider starts at the current month and moves every state and count", () => {
  const t = draw(records);
  assert.equal(t.slider?.getAttribute("min"), String(2025 * 12 + 1), "one month before the first date");
  assert.equal(t.slider?.getAttribute("max"), String(2026 * 12 + 5));
  assert.equal(t.slider?.getAttribute("aria-valuetext"), "January 2026");
  assert.equal(t.target.querySelector("label")?.getAttribute("for"), t.slider?.id);
  assert.deepEqual([...t.target.querySelectorAll("th")].map((th) => th.textContent), ["name", "State"]);
  assert.deepEqual(t.states(), ["Quiet/warning", "No data/none"]);
  t.move(2026, 6);
  assert.deepEqual(t.states(), ["Ended/danger", "No data/none"]);
  assert.deepEqual(t.counts(), ["Supported 0", "Quiet 0", "Ended 1", "No data 1"]);
  assert.equal(t.slider?.getAttribute("aria-valuetext"), "June 2026");
  assert.deepEqual(t.said, []);
  t.move(2025, 2, "change");
  assert.deepEqual(t.said, ["February 2025: Supported 1, Quiet 0, Ended 0, No data 1"]);
});

test("a record shown in two groups is counted once and updated in both", () => {
  const t = draw(records, [{ label: "One", records: [0, 1] }, { label: "Two", records: [0] }]);
  t.move(2026, 6);
  assert.deepEqual(t.states(), ["Ended/danger", "No data/none", "Ended/danger"]);
  assert.deepEqual(t.counts(), ["Supported 0", "Quiet 0", "Ended 1", "No data 1"]);
});

test("undated states show without a slider, and another `timeline` value stays text", () => {
  const undated = draw([records[1]!]);
  assert.equal(undated.slider, null);
  assert.deepEqual(undated.states(), ["No data/none"]);
  const other = draw([{ timeline: "soon" }]);
  assert.equal(other.slider, null);
  assert.equal(other.target.querySelector("td")?.textContent, "soon");
  assert.equal(other.target.querySelector("th")?.textContent, "timeline");
});
