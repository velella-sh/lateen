import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { THEME_CONTRACT_MAJOR, THEME_CONTRACT_MINOR } from "@velella/mizzen/contracts";
import { parse } from "yaml";
import { assertEngineContract, engineContractProblem } from "../src/engine-range.ts";
import { theme } from "../src/index.ts";

test("the installed engine's contract is inside the range Lateen declares", () => {
  assert.doesNotThrow(() => assertEngineContract({ major: THEME_CONTRACT_MAJOR, minor: THEME_CONTRACT_MINOR }));
});

test("an engine below the minimum minor fails early with a clear message", () => {
  const problem = engineContractProblem({ major: theme.contract.major, minor: theme.contract.minMinor - 1 });
  assert.match(problem ?? "", /Lateen needs theme contract 1\.1 or a later 1\.x; this Mizzen implements 1\.0\. Upgrade @velella\/mizzen/);
  assert.throws(() => assertEngineContract({ major: 1, minor: 0 }), /this Mizzen implements 1\.0/);
});

test("an engine with another major fails, and a later minor passes", () => {
  assert.match(engineContractProblem({ major: 2, minor: 0 }) ?? "", /this Mizzen implements 2\.0.*contract major 1/);
  assert.match(engineContractProblem({ major: 0, minor: 9 }) ?? "", /this Mizzen implements 0\.9/);
  assert.equal(engineContractProblem({ major: 1, minor: 7 }), undefined);
});

test("the range is a parameter, so a different declaration is checked the same way", () => {
  assert.equal(engineContractProblem({ major: 3, minor: 2 }, { major: 3, minMinor: 2 }), undefined);
  assert.match(engineContractProblem({ major: 3, minor: 1 }, { major: 3, minMinor: 2 }) ?? "", /needs theme contract 3\.2 or a later 3\.x/);
});

test("CI installs both ends of the declared Mizzen range and runs the acceptance suite on each", () => {
  const source = readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
  const workflow = parse(source) as {
    jobs: Record<string, { strategy?: { matrix?: { end?: string[] } }; steps: { run?: string }[] }>;
  };
  const job = workflow.jobs["engine-range"];
  assert.ok(job, "ci.yml has an engine-range job");
  assert.deepEqual(job.strategy?.matrix?.end, ["lowest", "highest"]);
  const commands = job.steps.map((step) => step.run ?? "").join("\n");
  assert.match(commands, /dependencies\["@velella\/mizzen"\]/, "both ends come from the range in package.json, so they cannot drift");
  assert.match(commands, /scripts\/npm-install\.ts --no-save/);
  assert.match(commands, /npm run test:acceptance/);
});
