import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { readerJourneyFixture } from "./acceptance/reader-journey.ts";
import { root } from "./integration-helpers.ts";

test("the reader journey freezes the public route, stages and byte-pinned source", () => {
  const fixture = readerJourneyFixture(root);
  const guide = readFileSync(join(root, "site/reader-journey-demo.md"), "utf8");
  const agent = readFileSync(join(root, "site/source-to-agent-demo.md"), "utf8");
  assert.equal(fixture.version, 1);
  assert.ok(guide.includes(`permalink: ${fixture.route}`));
  assert.deepEqual([...guide.matchAll(/^\d\. \*\*(.+)\*\*$/gm)].map((match) => match[1]), fixture.steps);
  for (const target of [fixture.answer, fixture.source, fixture.agent]) assert.ok(guide.includes(target));
  assert.ok(guide.includes(encodeURIComponent(fixture.query)));
  assert.ok(guide.includes(`\n   ${fixture.selection}\n`));
  assert.ok(agent.includes(`\n${fixture.selection}\n`));
  assert.ok(agent.includes(createHash("sha256").update(fixture.selection).digest("hex")));
});
