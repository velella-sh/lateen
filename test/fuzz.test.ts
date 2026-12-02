// Property tests that fuzz the parsers which read untrusted text: release tags, versions, and the
// numbers scraped from public pages. Each runs on many generated inputs, so a crash or a wrong
// accept shows up as a shrunk counterexample.
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { countAfter } from "../scripts/growth-snapshot.ts";
import { alreadyPublished, distTagOf, planRelease, tagProblems } from "../scripts/release-plan.ts";
import { gapAccepted, judge } from "../scripts/scorecard-gate.ts";

const numbers = fc.nat({ max: 999 });
const release = fc.record({ major: numbers, minor: numbers, patch: numbers });

test("a tag equal to v<version> for a release version is never rejected", () => {
  fc.assert(
    fc.property(release, ({ major, minor, patch }) => {
      const version = `${major}.${minor}.${patch}`;
      assert.deepEqual(tagProblems(`v${version}`, version), []);
    }),
  );
});

test("a tag that differs from v<version> is always rejected", () => {
  fc.assert(
    fc.property(release, fc.string(), ({ major, minor, patch }, tag) => {
      const version = `${major}.${minor}.${patch}`;
      fc.pre(tag !== `v${version}`);
      assert.ok(tagProblems(tag, version).length > 0);
    }),
  );
});

test("tagProblems never throws on any text", () => {
  fc.assert(fc.property(fc.string(), fc.string(), (tag, version) => void tagProblems(tag, version)));
});

test("only a prerelease goes to next, and a plan publishes exactly when npm does not serve the version", () => {
  fc.assert(
    fc.property(fc.string(), fc.string(), (version, served) => {
      assert.equal(distTagOf(version), version.includes("-") ? "next" : "latest");
      const plan = planRelease(version, served);
      assert.equal(plan.publish, !alreadyPublished(served, version));
      assert.equal(plan.publish, !plan.published);
    }),
  );
});

test("countAfter never throws and returns a number or null", () => {
  fc.assert(
    fc.property(fc.string(), (page) => {
      const found = countAfter(page, "Repositories");
      assert.ok(found === null || Number.isInteger(found));
    }),
  );
});

test("a score below 7 passes only with an accepted gap for the same version", () => {
  fc.assert(
    fc.property(fc.double({ min: 0, max: 6.99, noNaN: true }), fc.string(), fc.string(), (score, version, reason) => {
      assert.equal(judge(score, version, undefined).ok, false);
      assert.equal(judge(score, version, { version, reason }).ok, gapAccepted({ version, reason }, version));
    }),
  );
});

test("a score of 7 or more always passes, whatever the gap file holds", () => {
  fc.assert(fc.property(fc.double({ min: 7, max: 10, noNaN: true }), fc.anything(), (score, gap) => assert.equal(judge(score, "0.2.7", gap).ok, true)));
});
