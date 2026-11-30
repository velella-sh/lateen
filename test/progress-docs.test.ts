import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { OPTIONS, directive } from "../components/progress/index.ts";

const read = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const page = read("site/components/progress.md");

test("the page documents exactly the options progress reads", () => {
  const section = page.split("## Options\n")[1]?.split("\n## ")[0] ?? "";
  const names = [...section.matchAll(/^\| `([^`]+)` \|/gm)].map((m) => m[1]);
  assert.equal(directive, "progress");
  assert.deepEqual(names.sort(), [...OPTIONS].sort());
});

test("the page is a live progress meter and the index and navigation link it", () => {
  assert.match(page, /^layout: doc$/m);
  assert.match(page, /^permalink: \/components\/progress\/$/m);
  assert.match(page, /^::progress\{/m);
  assert.match(read("site/components/index.md"), /\(\.\/progress\/\)/);
  assert.match(read("site/_data/navigation.yml"), /\/components\/progress\//);
});

test("forced colours and print draw bars without relying on colour", () => {
  const forced = read("styles/forced-colors.css");
  const print = read("styles/print.css");
  assert.match(forced, /\.timeline-bar-predicted[^}]*border-block: medium dashed CanvasText/s);
  assert.match(forced, /\.progress-seg\[data-pattern="hatch"\]/);
  assert.match(print, /\.timeline-bar-predicted[^}]*border-block: medium dashed/s);
  assert.match(print, /print-color-adjust: exact/);
});
