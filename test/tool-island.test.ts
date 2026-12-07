// The tool island's server markup and its loading rules (#1266): it renders only where the page
// declares a tool, loads no island elsewhere, and keeps the description and the other way visible
// without JavaScript.
import assert from "node:assert/strict";
import { test } from "node:test";
import { all, attrs, build, textOf } from "./integration-helpers.ts";

const site = build("tool-island");

test("a tool page renders the frame with the engine's module URL and a hidden input frame", () => {
  const doc = site.document("/counter/");
  const [root] = all(doc, "[data-tool-island]");
  assert.ok(root, "the section is there");
  assert.match(root.getAttribute("data-src") ?? "", /^\/assets\/tools\/tool-counter\/counter\.[0-9a-f]+\.js$/);
  assert.equal(root.getAttribute("data-contract"), "1");
  assert.equal(root.getAttribute("data-network"), "false");
  assert.equal(textOf(root.querySelector("h2")), "Count words");
  assert.equal(root.getAttribute("aria-labelledby"), root.querySelector("h2")?.id);
  assert.equal(root.querySelector("[data-tool-frame]")?.hasAttribute("hidden"), true, "the frame waits for the module");
  assert.equal(root.querySelector("[data-tool-status]")?.getAttribute("role"), "status");
  assert.equal(root.querySelector("[data-tool-status]")?.getAttribute("aria-live"), "polite");
});

test("without JavaScript the description and the other way are visible", () => {
  const doc = site.document("/counter/");
  assert.match(textOf(doc.querySelector(".tool-island-about")), /Give the tool a text file/);
  const nojs = doc.querySelector("[data-tool-nojs]");
  assert.ok(nojs && !nojs.hasAttribute("hidden"));
  assert.match(textOf(nojs), /needs JavaScript/);
  assert.equal(nojs.querySelector("a")?.getAttribute("href"), "https://example.com/wc");
});

test("only the tool page loads the island and the page without the directive adds none of it", () => {
  const counter = site.html("/counter/");
  const other = site.html("/");
  assert.match(counter, /islands\/components\/tool-island\/client\.js/);
  assert.doesNotMatch(other, /tool-island/);
  assert.doesNotMatch(other, /assets\/tools\//);
});

test("labels point at their fields, and every string the island says is in the page language", () => {
  const doc = site.document("/counter/");
  for (const field of all(doc, "[data-tool-island] input, [data-tool-island] textarea")) {
    assert.ok(doc.querySelector(`label[for="${field.id}"]`), `${field.tagName} #${field.id} has a label`);
  }
  const strings = JSON.parse(doc.querySelector("[data-tool-island]")?.getAttribute("data-strings") ?? "{}") as Record<string, string>;
  assert.equal(strings.working, "Working…");
  assert.ok(Object.values(strings).every((value) => value !== ""));
  assert.deepEqual(attrs(doc, "[data-tool-run]", "type"), ["submit"]);
});

test("a network tool with private inputs renders the notice before the accessible approval action and labels the url field", () => {
  const doc = site.document("/forecast/");
  const [root] = all(doc, "[data-tool-island]");
  assert.ok(root);
  assert.equal(root.getAttribute("data-network"), "true");
  assert.equal(root.getAttribute("data-private-inputs"), "true");
  const urlInput = root.querySelector("[data-tool-url-input]");
  assert.ok(urlInput?.id);
  assert.equal(textOf(root.querySelector(`label[for="${urlInput.id}"]`)), "Public repository");
  const notice = root.querySelector("[data-tool-network-notice]");
  const approve = root.querySelector("[data-tool-approve]");
  assert.ok(notice?.id && approve);
  assert.equal(textOf(notice), "Fetches public metadata from api.github.com.");
  assert.equal(textOf(approve), "Fetch repository");
  assert.equal(approve.getAttribute("type"), "button");
  assert.equal(approve.getAttribute("aria-describedby"), notice.id);
  assert.ok(notice.compareDocumentPosition(approve) & 4, "approval action follows the notice");
});
