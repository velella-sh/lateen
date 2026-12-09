import assert from "node:assert/strict";
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { listStarters, root, startersDir } from "../scripts/check-starters.ts";
import { catalogueFile, starterCatalogue } from "../scripts/starter-catalogue.ts";
import { scratch, writeStarter } from "./starters-fixture.ts";

test("the public catalogue and preview images cover exactly the shipped starters", () => {
  assert.equal(readFileSync(catalogueFile, "utf8"), starterCatalogue(startersDir), "regenerate with node scripts/starter-catalogue.ts");
  assert.deepEqual(readdirSync(join(root, "site/starter-previews")).sort(), listStarters(startersDir).map((name) => `${name}.webp`));
});

test("missing inputs and unsafe starter names fail, and authored input stays literal", (t) => {
  const dir = scratch();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  assert.throws(() => starterCatalogue(dir), /No starters found/);
  writeStarter(dir, "fixture", "Fixture content");
  const source = join(dir, "fixture");
  rmSync(join(source, "starter.json"));
  assert.throws(() => starterCatalogue(dir), /fixture: starter.json is missing/);
  writeFileSync(join(source, "starter.json"), JSON.stringify({ title: "<script>example</script>", description: "[Click](javascript:example)" }));
  writeFileSync(join(source, "mizzen.yml"), 'title: Fixture\n# ```\n');
  const page = starterCatalogue(dir);
  assert.match(page, /&#60;script&#62;example&#60;\/script&#62;/);
  assert.match(page, /&#91;Click&#93;\(javascript:example\)/);
  assert.match(page, /````yaml\ntitle: Fixture\n# ```\n````/);
  writeStarter(dir, "bad name", "Fixture content");
  assert.throws(() => starterCatalogue(dir), /Invalid starter name/);
});
