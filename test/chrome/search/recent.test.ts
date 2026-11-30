import assert from "node:assert/strict";
import { test } from "node:test";
import {
  RECENT_KEY,
  RECENT_LIMIT,
  browserStorage,
  forgetRecent,
  readRecent,
  rememberRecent,
  type RecentStorage,
} from "../../../chrome/search/recent.ts";
import { optionList } from "../../../chrome/search/options.ts";

function memory(initial?: string): RecentStorage & { value: string | null } {
  const store = { value: initial ?? null, getItem: () => store.value, setItem: (_key: string, value: string) => void (store.value = value) };
  return store;
}

const blocked: RecentStorage = {
  getItem() {
    throw new Error("blocked");
  },
  setItem() {
    throw new Error("blocked");
  },
};

test("a remembered query comes back newest first, once, in its latest spelling", () => {
  const storage = memory();
  rememberRecent(storage, "cache");
  rememberRecent(storage, "deploy");
  rememberRecent(storage, "  Cache ");
  assert.deepEqual(readRecent(storage), ["Cache", "deploy"]);
});

test("the list keeps only the newest few and ignores blank queries", () => {
  const storage = memory();
  for (let i = 0; i < RECENT_LIMIT + 3; i += 1) rememberRecent(storage, `q${i}`);
  rememberRecent(storage, "   ");
  assert.equal(readRecent(storage).length, RECENT_LIMIT);
  assert.equal(readRecent(storage)[0], `q${RECENT_LIMIT + 2}`);
});

test("a forgotten query is removed", () => {
  const storage = memory();
  rememberRecent(storage, "a");
  rememberRecent(storage, "b");
  forgetRecent(storage, "a");
  assert.deepEqual(readRecent(storage), ["b"]);
});

test("missing, blocked, or malformed storage reads as empty and never throws", () => {
  assert.deepEqual(readRecent(undefined), []);
  assert.deepEqual(readRecent(blocked), []);
  assert.deepEqual(readRecent(memory("not json")), []);
  assert.deepEqual(readRecent(memory('{"a":1}')), []);
  assert.deepEqual(readRecent(memory('[1,"ok",""]')), ["ok"]);
  assert.doesNotThrow(() => rememberRecent(blocked, "x"));
  assert.doesNotThrow(() => rememberRecent(undefined, "x"));
  assert.doesNotThrow(() => forgetRecent(blocked, "x"));
  assert.doesNotThrow(() => browserStorage());
});

test("the store only ever writes under its own key", () => {
  const keys: string[] = [];
  rememberRecent({ getItem: () => null, setItem: (key) => void keys.push(key) }, "x");
  assert.deepEqual(keys, [RECENT_KEY]);
});

test("recent queries open their own group of query actions before the page actions", () => {
  const recent = {
    heading: "Recent searches",
    actions: [{ id: "recent:0", label: "cache", run: { kind: "query" as const, text: "cache" } }],
  };
  const list = optionList([], [{ id: "go", label: "Go" }], {}, undefined, recent);
  assert.deepEqual(list.groups.map((group) => group.heading), ["Recent searches", "Actions"]);
  assert.equal(list.rows[0]?.action?.run?.kind, "query");
});
