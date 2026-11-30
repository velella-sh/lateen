import assert from "node:assert/strict";
import { test } from "node:test";
import { expand, hasExpression, needsInstall, parseEnvFile, prepareSteps } from "../scripts/family-prepare.ts";

const workflow = `
jobs:
  other:
    steps:
      - run: echo not a build
  build:
    env:
      VERSION: "1"
    steps:
      - uses: actions/checkout@v7
      - name: Generate
        run: node tools/gen.js
      - name: Only on pushes
        if: github.event_name == 'push'
        run: echo skipped
      - name: Check
        run: '"$RUNNER_TEMP/site-tools/node_modules/.bin/mizzen" check docs'
      - name: Build
        run: '"$RUNNER_TEMP/site-tools/node_modules/.bin/mizzen" build docs --out out'
      - name: After
        run: node after.js
`;

test("prepareSteps keeps the run steps before the build and drops uses, conditional and Mizzen steps", () => {
  const plan = prepareSteps([workflow]);
  assert.deepEqual(plan?.steps.map((s) => s.name), ["Generate"]);
  assert.deepEqual(plan?.env, { VERSION: "1" });
  assert.equal(prepareSteps(["jobs:\n  a:\n    steps:\n      - run: echo hi\n"]), undefined);
});

test("needsInstall asks for an install only when no step installs the repository's dependencies", () => {
  assert.equal(needsInstall([{ run: "cd $RUNNER_TEMP/site-tools && npm ci" }], true), true);
  assert.equal(needsInstall([{ run: "npm ci" }], true), false);
  assert.equal(needsInstall([], false), false);
});

test("expand answers the runner expressions and hasExpression finds the rest", () => {
  const context = { temp: "/t", sha: "abc", token: "tok" };
  assert.equal(expand("${{ runner.temp }}/x ${{ github.sha }} ${{ github.token }}", context), "/t/x abc tok");
  assert.equal(hasExpression(expand("${{ github.event_name }}", context)), true);
});

test("parseEnvFile reads the lines a step appends to GITHUB_ENV", () => {
  assert.deepEqual(parseEnvFile("A=1\nB=x=y\n\n"), { A: "1", B: "x=y" });
});
