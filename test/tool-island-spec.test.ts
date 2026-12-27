// The conformance test for docs/spec/tool-island-ui/v1.md (#1266): the spec names every part of the
// installed engine's tool result, and the island draws what the spec says for each. It reads the
// engine from node_modules, so it runs against the installed package and nothing else.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { TOOL_CONTRACT_VERSION } from "@velella/mizzen/contracts";
import { SUPPORTED_CONTRACT, type Strings, type ToolDocument } from "../components/tool-island/contract.ts";
import { drawResult, type DrawnResult } from "../components/tool-island/result.ts";

const spec = readFileSync(new URL("../docs/spec/tool-island-ui/v1.md", import.meta.url), "utf8");
const schema = JSON.parse(readFileSync(new URL("../node_modules/@velella/mizzen/schema/tool-result.schema.json", import.meta.url), "utf8")) as {
  properties: Record<string, { enum?: string[] }>;
};

const strings = { result_heading: "Result", summary: "Summary", link: "Open source", download: "Save", download_heading: "Files to save" } as unknown as Strings;

function draw(result: DrawnResult): { target: Element; heading: Element } {
  const doc = new JSDOM("<!doctype html><div id=t hidden></div>").window.document;
  const target = doc.getElementById("t") as unknown as Element;
  const heading = drawResult(doc as unknown as ToolDocument, target as never, result, strings, (d) => `blob:x/${d.name}`, { lang: "en", now: new Date(0), announce: () => {} }) as unknown as Element;
  return { target, heading };
}

test("the spec is written for the contract version the theme supports", () => {
  assert.equal(SUPPORTED_CONTRACT, TOOL_CONTRACT_VERSION);
  assert.match(spec, new RegExp(`TOOL_CONTRACT_VERSION\` ${TOOL_CONTRACT_VERSION}`));
});

test("the spec names every field and every status of the installed tool result", () => {
  for (const field of Object.keys(schema.properties)) assert.match(spec, new RegExp(`\`${field}[\`:]`), `the spec maps \`${field}\``);
  for (const status of schema.properties.status?.enum ?? []) assert.match(spec, new RegExp(`\`status: "${status}"\``), `the spec maps status ${status}`);
  for (const input of ["file", "paste", "url"]) assert.match(spec, new RegExp(`\`${input}\``));
});

test("an ok result draws the summary, grouped tables, links and downloads the spec promises", () => {
  const { target, heading } = draw({
    status: "ok",
    message: "Found 2.",
    records: [
      { rule: "a", url: "https://example.com/a" },
      { rule: "b", url: "javascript:alert(1)" },
    ],
    summary: [{ label: "Found", value: 2 }],
    groups: [
      { label: "First", records: [0] },
      { label: "Second", records: [1] },
      { label: "Empty", records: [] },
    ],
    downloads: [{ name: "x.ics", mediaType: "text/calendar", text: "BEGIN" }],
  });
  assert.equal(heading.tagName, "H3");
  assert.equal(target.querySelectorAll("ul.stat-strip li").length, 1);
  assert.deepEqual([...target.querySelectorAll("table caption")].map((c) => c.textContent), ["First", "Second"]);
  assert.equal(target.querySelectorAll(".table-scroll > table.table").length, 2);
  assert.deepEqual([...target.querySelectorAll("td a")].map((a) => a.getAttribute("href")), ["https://example.com/a"]);
  assert.match(target.textContent ?? "", /javascript:alert\(1\)/, "an unsafe address stays as text");
  assert.equal(target.querySelector("a[download]")?.getAttribute("href"), "blob:x/x.ics");
});

test("records without groups draw one table, and no-data and error draw the message only", () => {
  const plain = draw({ status: "ok", message: "m", records: [{ a: 1, b: true }, { a: 2, c: { n: 1 } }] });
  assert.deepEqual([...plain.target.querySelectorAll("th")].map((th) => th.textContent), ["a", "b", "c"]);
  assert.equal(plain.target.querySelector("caption"), null);
  for (const status of ["no-data", "error"]) {
    const { target } = draw({ status, message: "Nothing here.", records: [{ a: 1 }], summary: [{ label: "x", value: 1 }] });
    assert.equal(target.querySelector("table"), null);
    assert.equal(target.querySelector(".stat-strip"), null);
    assert.ok(target.querySelector(`.tool-island-message-${status}`));
  }
});

test("module values are text, never markup", () => {
  const { target } = draw({ status: "ok", message: "<img src=x onerror=alert(1)>", records: [{ a: "<b>bold</b>" }] });
  assert.equal(target.querySelector("img"), null);
  assert.equal(target.querySelector("b"), null);
});
