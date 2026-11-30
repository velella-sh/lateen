import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { checkSitePolicy } from "../visual/index.ts";

const site = join(dirname(fileURLToPath(import.meta.url)), "../site");

test("the theme's own site passes the site policy", () => {
  const report = checkSitePolicy(site);
  assert.deepEqual(report.lines, ["site policy: ok"]);
});
