// The lazy search entry: the trigger appears at once, but the dialog, Pagefind loader, command
// palette, and ask agent load only on the first open (or on load on the search results page).
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  armSearch,
  type LazySearchEnv,
  type SearchTrigger,
  type TriggerEvent,
} from "../../../chrome/search/client.ts";
import type { ShortcutEvent as KeyEvent, ShortcutHint as KeyHint } from "../../../chrome/search/shortcut.ts";

function fakeTrigger(href: string | null = "/search/") {
  const attrs = new Map<string, string>();
  if (href !== null) attrs.set("href", href);
  const listeners = new Map<string, Set<(event: TriggerEvent) => void>>();
  let clicks = 0;
  const trigger: SearchTrigger = {
    hidden: true,
    getAttribute: (name) => attrs.get(name) ?? null,
    setAttribute: (name, value) => void attrs.set(name, value),
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)?.add(listener);
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener);
    },
    click() {
      clicks += 1;
    },
  };
  return {
    trigger,
    attrs,
    clickCount: () => clicks,
    click(event: TriggerEvent = { preventDefault() {} }) {
      for (const listener of listeners.get("click") ?? []) listener(event);
    },
    clickListeners: () => listeners.get("click")?.size ?? 0,
  };
}

function fakeEnv(platform: string, options: { eager?: boolean } = {}) {
  const listeners = new Set<(event: KeyEvent) => void>();
  let loads = 0;
  let resolveLoad: (() => void) | undefined;
  let rejectLoad: ((error: Error) => void) | undefined;
  const navigations: string[] = [];
  const env: LazySearchEnv = {
    platform,
    addEventListener(_type, listener) {
      listeners.add(listener);
    },
    removeEventListener(_type, listener) {
      listeners.delete(listener);
    },
    load() {
      loads += 1;
      return new Promise<void>((resolve, reject) => {
        resolveLoad = resolve;
        rejectLoad = reject;
      });
    },
    navigate(href) {
      navigations.push(href);
    },
    ...(options.eager === undefined ? {} : { eager: options.eager }),
  };
  return {
    env,
    loads: () => loads,
    navigations: () => navigations,
    resolve() {
      resolveLoad?.();
    },
    reject() {
      rejectLoad?.(new Error("chunk failed"));
    },
    keydown(event: KeyEvent) {
      for (const listener of listeners) listener(event);
    },
    keyListeners: () => listeners.size,
  };
}

function key(overrides: Partial<KeyEvent> = {}): KeyEvent & { prevented: boolean } {
  const event = {
    key: "k",
    metaKey: false,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    target: { tagName: "BODY" },
    prevented: false,
    preventDefault() {
      event.prevented = true;
    },
    ...overrides,
  };
  return event;
}

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

test("the trigger appears with its shortcut hint while the dialog code is not loaded", () => {
  const trigger = fakeTrigger("/search/");
  const hint: KeyHint = { textContent: null };
  const env = fakeEnv("MacIntel");
  armSearch(trigger.trigger, hint, env.env);

  assert.equal(trigger.trigger.hidden, false);
  assert.equal(trigger.attrs.get("role"), "button");
  assert.equal(trigger.attrs.get("aria-haspopup"), "dialog");
  assert.equal(hint.textContent, "⌘K");
  assert.equal(env.loads(), 0);
  assert.equal(trigger.clickCount(), 0);
});

test("the first click prevents navigation, loads once, and then opens the dialog", async () => {
  const trigger = fakeTrigger("/search/");
  const env = fakeEnv("Win32");
  armSearch(trigger.trigger, null, env.env);

  const first = { prevented: false, preventDefault() { this.prevented = true; } };
  trigger.click(first);
  trigger.click(first);
  assert.equal(first.prevented, true);
  assert.equal(env.loads(), 1, "rapid clicks share the one load");
  assert.equal(trigger.clickCount(), 0, "the trigger opens only after the dialog code is ready");

  env.resolve();
  await flush();
  assert.equal(trigger.clickCount(), 1);
  assert.equal(trigger.clickListeners(), 0, "the lazy click handler detaches after loading");
  assert.equal(env.keyListeners(), 0, "the lazy shortcut handler detaches after loading");
});

test("⌘K opens search on Apple platforms and Ctrl+K elsewhere, never while typing", async () => {
  const mac = fakeTrigger(null);
  const macEnv = fakeEnv("MacIntel");
  armSearch(mac.trigger, null, macEnv.env);
  const command = key({ metaKey: true });
  macEnv.keydown(command);
  assert.equal(command.prevented, true);
  assert.equal(macEnv.loads(), 1);
  macEnv.resolve();
  await flush();
  assert.equal(mac.clickCount(), 1);

  const typed = key({ metaKey: true, target: { tagName: "INPUT" } });
  const other = fakeTrigger(null);
  const otherEnv = fakeEnv("MacIntel");
  armSearch(other.trigger, null, otherEnv.env);
  otherEnv.keydown(typed);
  assert.equal(typed.prevented, false);
  assert.equal(otherEnv.loads(), 0);

  const wrongModifier = key({ ctrlKey: true });
  otherEnv.keydown(wrongModifier);
  assert.equal(wrongModifier.prevented, false);
  assert.equal(otherEnv.loads(), 0);
});

test("a failed chunk load falls back to the search link and retries on the next click", async () => {
  const trigger = fakeTrigger("/search/");
  const env = fakeEnv("Win32");
  armSearch(trigger.trigger, null, env.env);

  const first = { prevented: false, preventDefault() { this.prevented = true; } };
  trigger.click(first);
  assert.equal(env.loads(), 1);
  env.reject();
  await flush();
  assert.equal(first.prevented, true);
  assert.deepEqual(env.navigations(), ["/search/"], "the plain search link still navigates on failure");
  assert.equal(trigger.clickCount(), 0);

  trigger.click({ preventDefault() {} });
  assert.equal(env.loads(), 2, "the next click retries the failed load");
  env.resolve();
  await flush();
  assert.equal(trigger.clickCount(), 1);
});

test("the search results page loads the dialog code on load without opening the dialog", async () => {
  const trigger = fakeTrigger("/search/");
  const env = fakeEnv("Win32", { eager: true });
  armSearch(trigger.trigger, null, env.env);

  assert.equal(env.loads(), 1);
  assert.equal(trigger.clickCount(), 0);
  env.resolve();
  await flush();
  assert.equal(trigger.clickCount(), 0);
  assert.equal(trigger.clickListeners(), 0);
  assert.equal(env.keyListeners(), 0);
});
