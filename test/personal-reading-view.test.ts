import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseReadingFragment, readingFragment, type ReadingSettings } from "../components/personal-reading-view/model.ts";

interface Fixture {
  name: string;
  fragment: string;
  result: "absent" | "invalid" | ReadingSettings;
}

const spec = new URL("../docs/spec/personal-reading-view/", import.meta.url);
const { version, cases } = JSON.parse(readFileSync(new URL("fixtures.json", spec), "utf8")) as {
  version: number;
  cases: Fixture[];
};

test("the reading view documents its route and wire version", () => {
  assert.equal(version, 1);
  assert.match(readFileSync(new URL("v1.md", spec), "utf8"), /`\/personal-reading-view\/`/);
});

for (const { name, fragment, result } of cases) {
  test(`reading fragment: ${name}`, () => {
    const expected = result === "absent" ? undefined : result === "invalid" ? null : result;
    assert.deepEqual(parseReadingFragment(fragment), expected);
    if (expected) assert.equal(readingFragment(expected), fragment);
  });
}
