// The lazy source-mode entry: the switch appears at once, but stamping labels and wiring the mode
// wait for the first click, or happen on load for a ?source= jump.
import assert from "node:assert/strict";
import { test } from "node:test";
import { armSourceMode, type ClickEvent, type SourceControl, type SourceRoot } from "../../../chrome/source-mode/client.ts";

function fakeControl() {
  const listeners = new Map<string, (event: ClickEvent) => void>();
  let clicks = 0;
  const control: SourceControl = {
    addEventListener(_type, listener) {
      listeners.set("click", listener);
    },
    removeEventListener(_type, listener) {
      if (listeners.get("click") === listener) listeners.delete("click");
    },
    click() {
      clicks += 1;
    },
  };
  return {
    control,
    clicks: () => clicks,
    click() {
      const event = { prevented: false, preventDefault() { this.prevented = true; } };
      listeners.get("click")?.(event);
      return event;
    },
    listeners: () => listeners.size,
  };
}

test("the switch is revealed before the mode code loads and loads on first click", async () => {
  const button = fakeControl();
  const root: SourceRoot = {
    hidden: true,
    querySelector: (selector) => (selector === ".source-mode-button" ? button.control : null),
  };
  let loads = 0;
  let resolveLoad: (() => void) | undefined;
  armSourceMode(root, {
    search: "",
    load: () => {
      loads += 1;
      return new Promise<void>((resolve) => {
        resolveLoad = resolve;
      });
    },
  });

  assert.equal(root.hidden, false);
  assert.equal(loads, 0);
  const event = button.click();
  assert.equal(event.prevented, true);
  assert.equal(loads, 1);
  resolveLoad?.();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(button.clicks(), 1, "the control is clicked after the mode has wired it");
  assert.equal(button.listeners(), 0);
});

test("two clicks while the mode loads replay only one toggle", async () => {
  const button = fakeControl();
  const root: SourceRoot = {
    hidden: true,
    querySelector: (selector) => (selector === ".source-mode-button" ? button.control : null),
  };
  let resolveLoad: (() => void) | undefined;
  armSourceMode(root, {
    search: "",
    load: () =>
      new Promise<void>((resolve) => {
        resolveLoad = resolve;
      }),
  });
  button.click();
  button.click();
  resolveLoad?.();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(button.clicks(), 1);
});

test("a failed mode load is retried by the next click", async () => {
  const button = fakeControl();
  const root: SourceRoot = {
    hidden: true,
    querySelector: (selector) => (selector === ".source-mode-button" ? button.control : null),
  };
  let loads = 0;
  let resolveLoad: (() => void) | undefined;
  armSourceMode(root, {
    search: "",
    load: () => {
      loads += 1;
      if (loads === 1) return Promise.reject(new Error("chunk failed"));
      return new Promise<void>((resolve) => {
        resolveLoad = resolve;
      });
    },
  });
  button.click();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(loads, 1);
  assert.equal(button.clicks(), 0);
  button.click();
  assert.equal(loads, 2);
  resolveLoad?.();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(button.clicks(), 1);
});

test("a click during a ?source= load retries the load without replaying a toggle", async () => {
  const button = fakeControl();
  const root: SourceRoot = {
    hidden: true,
    querySelector: (selector) => (selector === ".source-mode-button" ? button.control : null),
  };
  let loads = 0;
  let resolveLoad: (() => void) | undefined;
  armSourceMode(root, {
    search: "?source=guide.md:3",
    load: () => {
      loads += 1;
      return new Promise<void>((resolve) => {
        resolveLoad = resolve;
      });
    },
  });
  button.click();
  assert.equal(loads, 1);
  resolveLoad?.();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(button.clicks(), 0, "boot owns the jump state and no toggle follows");
  assert.equal(button.listeners(), 0);
});

test("a ?source= jump loads the mode on arrival without clicking the switch", async () => {
  const button = fakeControl();
  const root: SourceRoot = {
    hidden: true,
    querySelector: (selector) => (selector === ".source-mode-button" ? button.control : null),
  };
  let loads = 0;
  armSourceMode(root, {
    search: "?source=guide.md:3",
    load: () => {
      loads += 1;
      return Promise.resolve();
    },
  });
  assert.equal(loads, 1);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(button.clicks(), 0);
  assert.equal(button.listeners(), 0);
});

test("no ?source= parameter leaves the mode unloaded", () => {
  const button = fakeControl();
  const root: SourceRoot = {
    hidden: true,
    querySelector: (selector) => (selector === ".source-mode-button" ? button.control : null),
  };
  let loads = 0;
  armSourceMode(root, {
    search: "?q=other",
    load: () => {
      loads += 1;
      return Promise.resolve();
    },
  });
  assert.equal(loads, 0);
  assert.equal(button.listeners(), 1);
});
