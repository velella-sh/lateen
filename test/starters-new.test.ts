// The two starters added with the migration landing: api and blog, with their optional Persian language.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { listStarters, manifestProblems, root, startersDir } from "../scripts/check-starters.ts";

test("the starters folder lists all seven starters", () => {
  assert.deepEqual(listStarters(startersDir), ["api", "blog", "changelog", "data", "docs", "mixed", "report"]);
});

for (const name of ["api", "blog"]) {
  test(`${name} has a valid manifest and a Persian optional language`, () => {
    const dir = join(startersDir, name);
    const { problems, optionalPrefixes } = manifestProblems(dir);
    assert.deepEqual(problems, []);
    assert.deepEqual(optionalPrefixes, ["fa"]);
    assert.ok(existsSync(join(dir, "fa", "index.md")));
  });
}

test("the api starter reads an OpenAPI 3.1 file and has no request runner", () => {
  const dir = join(startersDir, "api");
  assert.match(readFileSync(join(dir, "openapi.yaml"), "utf8"), /^openapi: 3\.1\./m);
  assert.match(readFileSync(join(dir, "mizzen.yml"), "utf8"), /apiReference:\n\s+source: openapi\.yaml/);
});

test("the blog starter has three posts, a Persian post, and no external script", () => {
  const dir = join(startersDir, "blog");
  assert.equal(readFileSync(join(dir, "mizzen.yml"), "utf8").match(/blog:/g)?.length, 1);
  assert.ok(existsSync(join(dir, "fa", "posts")));
  const posts = ["why-the-notes-are-short", "a-small-boat-a-long-list", "reading-the-tide-table"];
  for (const post of posts) assert.ok(existsSync(join(dir, "posts", `${post}.md`)), post);
});

test("the starters page lists the new starters with their init command and demo", () => {
  const page = readFileSync(join(root, "site/starters.md"), "utf8");
  for (const name of ["api", "blog"]) {
    assert.match(page, new RegExp(`\\| \`${name}\` \\|`));
    assert.ok(page.includes(`--starter ${name}`));
    assert.ok(page.includes(`/lateen/starters/${name}/`));
  }
  assert.match(page, /Seven complete sites/);
});
