// The home page's proof strip is generated from the gallery data and the scorecard report. It must stay current,
// say only what the scorecard says, and work without JavaScript.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { END, HOME_FILE, PROOF_CELLS, PROOF_FILE, START, homeProof, renderStrip, staleFiles, withStrip, type HomeProof } from "../scripts/home-proof.ts";
import type { GalleryData } from "../scripts/theme-gallery-data.ts";

const read = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const proof = JSON.parse(readFileSync(PROOF_FILE, "utf8")) as HomeProof;
const home = readFileSync(HOME_FILE, "utf8");

test("the committed data file and strip match the gallery and the scorecard", () => {
  assert.deepEqual(staleFiles(), []);
});

test("the strip shows four gallery cells and the headline line of the scorecard badge", () => {
  assert.deepEqual(proof.gallery.map((cell) => cell.id), [...PROOF_CELLS]);
  assert.equal(proof.gallery.length, 4);
  const badge = JSON.parse(read("site/scorecard/badge.json")) as { message: string };
  assert.equal(proof.scorecard.line, badge.message);
  assert.equal(proof.scorecard.id, (JSON.parse(read("site/_data/scorecard/latest.json")) as { id: string }).id);
});

test("the home page links the gallery and the scorecard and ships no script", () => {
  const strip = home.slice(home.indexOf(START), home.indexOf(END));
  assert.ok(strip.includes("](/themes/)") && strip.includes("](/scorecard/)"));
  assert.doesNotMatch(strip, /<script|<style|<svg|onclick/i);
  for (const cell of proof.gallery) assert.match(cell.alt, /\S/);
});

test("a cell that is not in the gallery stops the build", () => {
  const empty: GalleryData = { version: 1, layouts: [], directions: [], presets: [] };
  assert.throws(() => homeProof(empty, JSON.parse(read("site/_data/scorecard/latest.json"))), /no cell lateen/);
});

test("the strip replaces its own block and appends when there is none", () => {
  const strip = renderStrip(proof);
  assert.equal(withStrip(withStrip("# Home\n", strip), strip), withStrip("# Home\n", strip));
  assert.ok(withStrip(`before\n${START}\nold\n${END}\nafter\n`, strip).endsWith("after\n"));
});
