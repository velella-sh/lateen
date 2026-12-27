import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { buildReport } from "../scripts/api-report.ts";
import { createDeprecationWarner, DEPRECATIONS, deprecationMessage, resolveDeprecatedOptions, type Deprecation } from "../src/deprecate.ts";
import { rmSync, tempTree, themeFixture } from "./helpers/api-fixture.ts";

/** A fixture deprecation: the option `oldLabel` moves to `known.label`. */
const OPTION: Deprecation = { item: "option:oldLabel", since: "0.2.6", removedIn: "0.2.7", replacement: "option:known.label" };

test("a deprecated option still works, warns once with the replacement and the removal release, and is in the report", () => {
  const lines: string[] = [];
  const warner = createDeprecationWarner((line) => lines.push(line));

  // The same site config reaches the theme from several units in one build.
  const options = { oldLabel: "Hello", known: { other: 1 } };
  const first = resolveDeprecatedOptions(options, [OPTION], warner) as { known: { label?: string; other: number } };
  const second = resolveDeprecatedOptions(options, [OPTION], warner) as { known: { label?: string } };

  assert.equal(first.known.label, "Hello", "the build keeps working: the value reaches the replacement");
  assert.equal(second.known.label, "Hello");
  assert.deepEqual(options, { oldLabel: "Hello", known: { other: 1 } }, "the site's own object is not changed");
  assert.equal(lines.length, 1, "one warning per item per build");
  assert.match(lines[0] ?? "", /oldLabel is deprecated since 0\.2\.6 and will be removed in 0\.2\.7; use known\.label instead/);

  const root = tempTree(themeFixture({ "schema/options.schema.json": JSON.stringify({ properties: { oldLabel: {}, known: { properties: { label: {} } } } }) }));
  try {
    const item = buildReport(root, [OPTION], { stable: ["option:oldLabel"], internal: [] }).items.find((entry) => entry.id === "option:oldLabel");
    assert.deepEqual(item?.deprecated, { since: "0.2.6", removedIn: "0.2.7", replacement: "option:known.label" });
  } finally {
    rmSync(root, { recursive: true });
  }
});

test("an explicit replacement wins, and a site that sets no deprecated option gets its object back", () => {
  const warner = createDeprecationWarner(() => {});
  const explicit = { oldLabel: "Old", known: { label: "New" } };
  assert.equal((resolveDeprecatedOptions(explicit, [OPTION], warner) as typeof explicit).known.label, "New");
  const clean = { known: { label: "New" } };
  assert.equal(resolveDeprecatedOptions(clean, [OPTION], warner), clean);
  assert.equal(resolveDeprecatedOptions(undefined, [OPTION], warner), undefined);
});

test("the 0.2.6 token aliases are a real deprecation, recorded in the report for removal in 0.2.10", () => {
  const theme = readFileSync(new URL("../styles/src/theme.css", import.meta.url), "utf8");
  const tokens = readFileSync(new URL("../styles/tokens.css", import.meta.url), "utf8");
  for (const { item, replacement } of DEPRECATIONS) {
    const name = item.slice("css-property:".length);
    assert.match(theme, new RegExp(`${name}:`), `${name} is still defined, so it still works`);
    assert.doesNotMatch(tokens, new RegExp(`^\\s*${name}:`, "m"), `${name} is an alias, not a token`);
    assert.match(tokens + theme, new RegExp(`${(replacement ?? "").slice("css-property:".length)}:`), `${replacement} exists`);
  }
  const report = buildReport(new URL("../", import.meta.url).pathname);
  const night = report.items.find((entry) => entry.id === "css-property:--night");
  assert.deepEqual(night?.deprecated, { since: "0.2.6", removedIn: "0.2.10", replacement: "css-property:--palette-night" });
  assert.match(deprecationMessage(DEPRECATIONS[0]!), /deprecated since 0\.2\.6 and will be removed in 0\.2\.10; use --palette-night instead/);
});

test("every deprecation is removed at least one release after it starts", () => {
  const minor = (version: string): number => Number(version.split(".")[1]) * 1000 + Number(version.split(".")[2]);
  for (const { item, since, removedIn } of DEPRECATIONS) assert.ok(minor(removedIn) > minor(since), `${item} must wait at least one release`);
  assert.equal(new Set(DEPRECATIONS.map((entry) => entry.item)).size, DEPRECATIONS.length, "no item is deprecated twice");
});
