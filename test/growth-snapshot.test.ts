// The growth snapshot runs on recorded API responses, never on the network.
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSnapshot, countAfter } from "../scripts/growth-snapshot.ts";

const dependentsPage = `<a class="btn">Repositories <span class="Counter">1,204</span></a><a>Packages 3</a>`;
const npmPage = `<h3>Dependents</h3><span>17</span>`;

test("counts are read after their label, commas removed", () => {
  assert.equal(countAfter(dependentsPage, "Repositories"), 1204);
  assert.equal(countAfter(npmPage, "Dependents"), 17);
  assert.equal(countAfter("nothing here", "Dependents"), null);
});

test("one record carries the date, the version, and every number", () => {
  const snapshot = buildSnapshot({
    date: "2026-12-02",
    version: "0.2.7",
    repo: { stargazers_count: 321, forks_count: 12, subscribers_count: 9 },
    dependentsPage,
    downloads: { downloads: 4567 },
    npmPage,
  });
  assert.deepEqual(snapshot, {
    date: "2026-12-02",
    version: "0.2.7",
    github: { stars: 321, forks: 12, watchers: 9, dependents: 1204 },
    npm: { weeklyDownloads: 4567, dependents: 17 },
  });
  assert.deepEqual(JSON.parse(JSON.stringify(snapshot)), snapshot);
});

test("a page that cannot be read gives null instead of a made-up number", () => {
  const snapshot = buildSnapshot({
    date: "2026-12-02",
    version: "0.2.7",
    repo: { stargazers_count: 1, forks_count: 0, subscribers_count: 1 },
    dependentsPage: "",
    downloads: { downloads: 0 },
    npmPage: "",
  });
  assert.equal(snapshot.github.dependents, null);
  assert.equal(snapshot.npm.dependents, null);
});
