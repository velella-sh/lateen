// The copy entries reveal their hidden button at once and load the shared island only when the
// reader presses it. This drives the browser entry with a fake document, clipboard, and fetch.
import assert from "node:assert/strict";
import { test } from "node:test";
import { wireCopyButton } from "../../../chrome/copy-markdown/wire.ts";

function stubGlobal(name: string, value: unknown): () => void {
  const original = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  return () => {
    if (original === undefined) delete (globalThis as Record<string, unknown>)[name];
    else Object.defineProperty(globalThis, name, original);
  };
}

function setup(selector: string, statusSelector: string) {
  const attrs = new Map<string, string>();
  const listeners: Array<() => void> = [];
  const button = {
    hidden: true,
    dataset: { markdown: "/page/index.md", copied: "Copied", copyFailed: "Failed" },
    addEventListener(_type: string, listener: () => void) {
      listeners.push(listener);
    },
  };
  const status = { textContent: "", attrs: attrs as Map<string, string>, setAttribute(name: string, value: string) { attrs.set(name, value); }, removeAttribute(name: string) { attrs.delete(name); } };
  const document = {
    querySelector(query: string) {
      return query === selector ? button : query === statusSelector ? status : null;
    },
  };
  let writes: string[] = [];
  const navigator = { clipboard: { writeText: (text: string) => { writes.push(text); return Promise.resolve(); } } };
  const fetch = async (url: string) => ({ ok: true, status: 200, text: async () => `markdown:${url}` });
  return { button, status, document, navigator, fetch, writes: () => writes, click: () => listeners.forEach((listener) => listener()) };
}

test("copy-markdown reveals the button and copies through the island loaded on click", async () => {
  const fake = setup("[data-copy-markdown-button]", "[data-copy-markdown-status]");
  const restoreDocument = stubGlobal("document", fake.document);
  const restoreNavigator = stubGlobal("navigator", fake.navigator);
  const restoreFetch = stubGlobal("fetch", fake.fetch);
  try {
    const url = new URL("../../../chrome/copy-markdown/client.ts", import.meta.url);
    url.search = "lazy-entry-test";
    await import(url.href);
    assert.equal(fake.button.hidden, false);
    fake.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.deepEqual(fake.writes(), ["markdown:/page/index.md"]);
    assert.equal(fake.status.textContent, "Copied");
  } finally {
    restoreFetch();
    restoreNavigator();
    restoreDocument();
  }
});

test("a failed copy chunk announces failure and the next click retries", async () => {
  let attempts = 0;
  let copied = 0;
  let listener: (() => void) | undefined;
  const button = {
    hidden: true,
    dataset: { markdown: "/page/index.md", copied: "Copied", copyFailed: "Copy failed" },
    addEventListener(_type: string, next: () => void) {
      listener = next;
    },
  };
  const status = { textContent: "" };
  wireCopyButton(
    "[button]",
    "[status]",
    () => {
      attempts += 1;
      if (attempts === 1) return Promise.reject(new Error("chunk failed"));
      return Promise.resolve({
        copy: () => {
          copied += 1;
          return Promise.resolve();
        },
        browserFetch: () => Promise.resolve(""),
      } as never);
    },
    {
      document: {
        querySelector(selector: string) {
          return selector === "[button]" ? button : selector === "[status]" ? status : null;
        },
      },
      navigator: { clipboard: { writeText: () => Promise.resolve() } },
      fetch: () => Promise.resolve({ ok: true, text: () => Promise.resolve("") }),
    },
  );
  assert.equal(button.hidden, false);
  listener?.();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(attempts, 1);
  assert.equal(copied, 0);
  assert.equal(status.textContent, "Copy failed");
  listener?.();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(attempts, 2);
  assert.equal(copied, 1);
});

test("wireCopyButton keeps the button hidden without a clipboard, fetch, or Markdown address", () => {
  for (const [label, globals, markdown] of [
    ["no clipboard", { document: {}, navigator: {}, fetch: () => {} }, "/page/index.md"],
    ["no fetch", { document: {}, navigator: { clipboard: { writeText: () => Promise.resolve() } } }, "/page/index.md"],
    [
      "no markdown address",
      { document: {}, navigator: { clipboard: { writeText: () => Promise.resolve() } }, fetch: () => {} },
      "",
    ],
  ] as const) {
    let listener: (() => void) | undefined;
    const button = {
      hidden: true,
      dataset: { markdown },
      addEventListener(_type: string, next: () => void) {
        listener = next;
      },
    };
    const status = { textContent: "" };
    const document = {
      querySelector(selector: string) {
        return selector === "[button]" ? button : selector === "[status]" ? status : null;
      },
    };
    let loads = 0;
    wireCopyButton(
      "[button]",
      "[status]",
      () => {
        loads += 1;
        return Promise.reject(new Error("must not load"));
      },
      { ...globals, document },
    );
    assert.equal(button.hidden, true, label);
    assert.equal(listener, undefined, `${label}: no click is wired`);
    assert.equal(loads, 0, `${label}: the island is not loaded`);
  }
});

test("the page agent menu reveals its button and shares the same island", async () => {
  const fake = setup("[data-page-agent-copy]", "[data-page-agent-status]");
  const restoreDocument = stubGlobal("document", fake.document);
  const restoreNavigator = stubGlobal("navigator", fake.navigator);
  const restoreFetch = stubGlobal("fetch", fake.fetch);
  try {
    const url = new URL("../../../chrome/page-agent-menu/client.ts", import.meta.url);
    url.search = "lazy-entry-test";
    await import(url.href);
    assert.equal(fake.button.hidden, false);
    fake.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.deepEqual(fake.writes(), ["markdown:/page/index.md"]);
    assert.equal(fake.status.textContent, "Copied");
  } finally {
    restoreFetch();
    restoreNavigator();
    restoreDocument();
  }
});
