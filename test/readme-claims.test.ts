// The README is the first thing a visitor reads, and the npm page. Everything it claims in its top section links to
// the page that shows it, its images name a release tag and not `main`, and public text never names the old origin
// repository.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { RAW_BASE, imageProblems, readmeImageUrls, repositoryImages, unresolved } from "../scripts/readme-urls.ts";

const read = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const readme = read("README.md");
const version = (JSON.parse(read("package.json")) as { version: string }).version;

/** Everything before the first `##` heading: the hero, the badges and the proof lines. */
const top = readme.slice(0, readme.indexOf("\n## "));

test("every claim in the top section has a link", () => {
  // The hero is HTML blocks; the claims are the Markdown lines outside them.
  const prose = top.split("\n").filter((line) => line.trim() !== "" && !/^\s*</.test(line) && !/^\s*[-*]\s*$/.test(line) && !/^---+$/.test(line));
  assert.ok(prose.length >= 3, "the top section has its three proof lines");
  for (const line of prose) assert.match(line, /\]\(https?:\/\/[^)\s]+\)/, `no link in: ${line}`);
  // The sentence in the HTML hero links too.
  assert.match(top, /<a href="https:\/\/velella\.sh\/lateen\/">Lateen<\/a> is a documentation theme/);
});

test("the three proof lines link the scorecard, the gallery and the accessibility report", () => {
  for (const page of ["scorecard", "themes", "accessibility"]) assert.ok(top.includes(`](https://velella.sh/lateen/${page}/)`), page);
});

test("the top section states no number: the scorecard badge carries them", () => {
  const prose = top.replace(/<[^>]*>/g, " ").replace(/\]\([^)]*\)/g, "]");
  assert.doesNotMatch(prose, /\b\d+(?:\.\d+)?\s*(?:%|axe|kB|KB|ms|findings)/);
});

test("every image of this repository names a release tag, never main", () => {
  assert.deepEqual(imageProblems(readme, version), []);
  for (const url of readmeImageUrls(readme)) assert.ok(!/\/main\//.test(url), url);
});

test("the release check wants the tag of the version being released", () => {
  const tagged = (tag: string): string => `<img src="${RAW_BASE}${tag}/a.jpg" alt="a">`;
  assert.deepEqual(imageProblems(tagged("v1.2.3"), "1.2.3", true), []);
  assert.match(imageProblems(tagged("v1.2.2"), "1.2.3", true).join(), /does not match 1\.2\.3/);
  assert.match(imageProblems(tagged("main"), "1.2.3").join(), /not a release tag/);
  assert.match(imageProblems(tagged("v1.2.2"), "1.2.3").join(), /does not match/);
  assert.deepEqual(imageProblems(tagged("v1.3.0"), "1.2.3"), []);
  assert.match(imageProblems("no images", "1.2.3").join(), /no image/);
});

test("every image the README takes from this repository is in the repository", () => {
  const missing = repositoryImages(readme).filter((image) => !existsSync(new URL(`../${image.path}`, import.meta.url)));
  assert.deepEqual(missing.map((image) => image.path), []);
});

test("an unreachable image is named, and a reachable one is not", async () => {
  const answers = new Map([["https://a/ok", 200], ["https://a/gone", 404]]);
  const failed = await unresolved(["https://a/ok", "https://a/gone", "https://a/gone", "https://a/down"], async (url) => {
    const status = answers.get(url);
    if (status === undefined) throw new Error("offline");
    return { ok: status === 200, status };
  });
  assert.deepEqual(failed, ["https://a/gone answered 404", "https://a/down failed: offline"]);
});

test("the badges are the family's: a dark label, and every one has an accessible name", () => {
  const badges = [...readme.matchAll(/<img alt="([^"]+)" src="(https:\/\/(?:img\.shields\.io|skills\.sh)[^"]+)"/g)];
  const names = badges.map((badge) => badge[1]);
  for (const name of ["CI", "npm", "npm provenance", "coverage", "Lateen scorecard", "OpenSSF Scorecard", "skills.sh"]) assert.ok(names.includes(name), name);
  for (const [, name, src] of badges) if (src !== undefined && new URL(src).hostname === "img.shields.io") assert.match(src, /labelColor=1F1F28/, `${name} uses the dark label`);
});

test("public text does not name the old origin repository", () => {
  for (const file of ["README.md", "CONTRIBUTING.md", "package.json"]) assert.doesNotMatch(read(file), /\blatten\b/i, file);
});
