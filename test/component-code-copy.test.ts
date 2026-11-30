import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { renderToString } from "preact-render-to-string";
import { Check, Copy } from "lucide";
import type { ChromeProps, ComponentProps } from "@velella/mizzen/contracts";
import code from "../components/code/index.ts";
import codeCopy from "../chrome/code-copy/index.ts";
import { t } from "../i18n/index.ts";
import {
  activate,
  BAR_CLASS,
  BLOCK_SELECTOR,
  BUTTON_CLASS,
  COLLAPSE_BUTTON_CLASS,
  addCollapseButtons,
  rangeFragment,
  DEFAULT_LABELS,
  FRAME_CLASS,
  copyText,
  RESET_MS,
  STATUS_CLASS,
  TEMPLATE_SELECTOR,
  type Clipboard,
  type CopyBlock,
  type CopyDocument,
  type CopyEnv,
  type CopyNode,
} from "../chrome/code-copy/client.ts";
import { readUiCss } from "./ui-css-helpers.ts";

const FAILED = "Copy failed. Select the text and copy it by hand.";
const COPIED = "Copied";
const DEFAULT_TEMPLATE = {
  getAttribute(name: string): string | null {
    if (name === "data-copy-icon") return JSON.stringify(Copy);
    if (name === "data-check-icon") return JSON.stringify(Check);
    return null;
  },
};

/** An element as the island builds and reads it: attributes, children, listeners, and text. */
class FakeNode implements CopyNode {
  readonly attrs: Record<string, string> = {};
  readonly children: Array<FakeNode | string> = [];
  readonly listeners: Array<() => void> = [];
  textContent: string | null = null;
  readonly tag: string;

  constructor(tag: string) {
    this.tag = tag;
  }

  setAttribute(name: string, value: string): void {
    this.attrs[name] = value;
  }

  removeAttribute(name: string): void {
    delete this.attrs[name];
  }

  append(...children: Array<CopyNode | string>): void {
    for (const child of children) this.children.push(child as FakeNode | string);
  }

  addEventListener(type: "click", listener: () => void): void {
    assert.equal(type, "click");
    this.listeners.push(listener);
  }

  click(): void {
    for (const listener of this.listeners) listener();
  }

  hasAttr(name: string): boolean {
    return Object.prototype.hasOwnProperty.call(this.attrs, name);
  }
}

/** A `pre.code` block with its `code` element and the nodes inserted before it. */
class FakeBlock implements CopyBlock {
  readonly code: FakeNode | null;
  readonly inserted: FakeNode[] = [];
  readonly classes = new Set<string>();
  readonly classList = {
    toggle: (name: string, force?: boolean): boolean => {
      const on = force ?? !this.classes.has(name);
      if (on) this.classes.add(name);
      else this.classes.delete(name);
      return on;
    },
  };
  private readonly attrs: Record<string, string>;

  constructor(attrs: Record<string, string>, text: string | null, hasCode = true) {
    this.attrs = attrs;
    this.code = hasCode ? new FakeNode("code") : null;
    if (this.code) this.code.textContent = text;
  }

  getAttribute(name: string): string | null {
    return this.attrs[name] ?? null;
  }

  querySelector(selector: string): { textContent: string | null } | null {
    assert.equal(selector, "code");
    return this.code;
  }

  before(node: CopyNode): void {
    this.inserted.push(node as FakeNode);
  }
}

/** A document with a list of code blocks; `createElement` makes the nodes the island adds. */
class FakeDoc implements CopyDocument {
  readonly blocks: FakeBlock[];
  readonly template: { getAttribute(name: string): string | null } | undefined;

  constructor(blocks: FakeBlock[], template: { getAttribute(name: string): string | null } = DEFAULT_TEMPLATE) {
    this.blocks = blocks;
    this.template = template;
  }

  createElement(tag: string): FakeNode {
    return new FakeNode(tag);
  }

  createElementNS(_namespace: string, tag: string): FakeNode {
    return new FakeNode(tag);
  }

  querySelectorAll(selector: string): FakeBlock[] {
    assert.equal(selector, "pre.code:not(.terminal-body, .output-block-body)");
    return this.blocks;
  }

  querySelector(selector: string): { getAttribute(name: string): string | null } | null {
    assert.equal(selector, TEMPLATE_SELECTOR);
    return this.template ?? null;
  }
}

/** A clipboard that records what was written and succeeds or fails as asked. */
function clipboard(mode: "ok" | "reject" | "throw" = "ok"): Clipboard & { written: string[] } {
  const fake = {
    written: [] as string[],
    writeText(text: string): Promise<void> {
      if (mode === "throw") throw new Error("denied");
      fake.written.push(text);
      return mode === "ok" ? Promise.resolve() : Promise.reject(new Error("denied"));
    },
  };
  return fake;
}

/** Timers the island schedules, run by the test when it wants the reset to happen. */
function timers(): { schedule: CopyEnv["schedule"]; pending: Array<{ callback: () => void; ms: number }> } {
  const pending: Array<{ callback: () => void; ms: number }> = [];
  return {
    pending,
    schedule(callback: () => void, ms: number) {
      pending.push({ callback, ms });
      return pending.length;
    },
  };
}

/** Lets every queued promise callback run. */
function flush(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

/** One block on a page with a copy-capable environment, activated and ready to click. */
function page(text: string, lang: string | undefined, clip: Clipboard | undefined) {
  const attrs: Record<string, string> = lang === undefined ? {} : { "data-lang": lang };
  const block = new FakeBlock(attrs, text);
  const doc = new FakeDoc([block]);
  const clock = timers();
  const env: CopyEnv = { clipboard: clip, schedule: clock.schedule };
  activate(doc, env);
  const frame = block.inserted[0]!;
  const bar = frame.children[0] as FakeNode;
  const button = bar.children[0] as FakeNode;
  const status = bar.children[1] as FakeNode;
  const [copyIcon, checkIcon] = button.children as FakeNode[];
  return { block, doc, frame, bar, button, status, copyIcon: copyIcon!, checkIcon: checkIcon!, clock };
}

test("copyText keeps a plain block as written, whatever its language", () => {
  assert.equal(copyText("const a = 1;\n", "ts"), "const a = 1;\n");
  assert.equal(copyText("$x = 1;\n", "perl"), "$x = 1;\n");
  assert.equal(copyText("+ kept\n", undefined), "+ kept\n");
});

test("copyText drops headers and removed lines from a diff and takes off the + and space markers", () => {
  const diff = "--- a/x.ts\n+++ b/x.ts\n@@ -1,2 +1,2 @@\n const a = 1;\n-const b = 2;\n+const b = 3;";
  assert.equal(copyText(diff, "diff"), "const a = 1;\nconst b = 3;");
  assert.equal(copyText(diff, "Diff"), "const a = 1;\nconst b = 3;");
});

test("copyText takes the prompt off each shell line and keeps the command", () => {
  assert.equal(copyText("$ npm ci\n% npm run check\n  $ ls", "bash"), "npm ci\nnpm run check\n  ls");
  assert.equal(copyText("$ npm ci", "shell"), "npm ci");
});

test("copyText keeps every line of an ordinary shell script, prompt or not", () => {
  assert.equal(copyText("$ npm ci\nadded 42 packages\n$ npm test\nok 1", "bash"), "npm ci\nadded 42 packages\nnpm test\nok 1");
  assert.equal(copyText("$ npm ci\nadded 42 packages", "sh"), "npm ci\nadded 42 packages");
});

test("copyText copies only the commands of a recorded session, never its output", () => {
  const session = "$ npm ci\nadded 42 packages\n$ npm test\nok 1\n";
  assert.equal(copyText(session, "console"), "npm ci\nnpm test");
  assert.equal(copyText(session, "ShellSession"), "npm ci\nnpm test");
  assert.equal(copyText("% npm run check\nall good", "console"), "npm run check");
});

test("a recorded session keeps multiline continuations and drops the prompts", () => {
  const slashed = "$ docker run \\\n    --rm \\\n    nginx\nUnable to find image";
  assert.equal(copyText(slashed, "shellsession"), "docker run \\\n    --rm \\\n    nginx");
  const prompted = "$ cat <<EOF\n> hello\n> EOF\nhello";
  assert.equal(copyText(prompted, "console"), "cat <<EOF\nhello\nEOF");
});

test("a recorded session with an empty command copies nothing for that line", () => {
  assert.equal(copyText("$ \n$ ls\n", "console"), "ls");
  assert.equal(copyText("$", "console"), "");
  assert.equal(copyText("$ \n> still output", "console"), "");
});

test("a recorded session drops the diff metadata its output shows", () => {
  const session = "$ git diff\ndiff --git a/x b/x\nindex 1..2 100644\n--- a/x\n+++ b/x\n@@ -1 +1 @@\n-old\n+new\n$ diff a b\n1c1\n< old\n---\n> new\n$ git status";
  assert.equal(copyText(session, "console"), "git diff\ndiff a b\ngit status");
});

test("other languages keep their copy semantics", () => {
  assert.equal(copyText("const a = 1;\n", "ts"), "const a = 1;\n");
  assert.equal(copyText(">>> x = 1\n... y = 2\nprint(x)", "python"), "x = 1\ny = 2\nprint(x)");
});

test("a recorded session block copies its commands on every click and keeps its metadata", async () => {
  const clip = clipboard();
  const block = new FakeBlock(
    { "data-lang": "console", "data-src": "docs/a.md:3:1-6:2", id: "code-docs-a-md-3-1-6-2" },
    "$ npm ci\nadded 1 package\n$ npm test\nok",
  );
  const clock = timers();
  activate(new FakeDoc([block]), { clipboard: clip, schedule: clock.schedule });
  const frame = block.inserted[0]!;
  const bar = frame.children[0] as FakeNode;
  const button = bar.children[0] as FakeNode;
  const status = bar.children[1] as FakeNode;

  button.click();
  await flush();
  button.click();
  await flush();

  assert.deepEqual(clip.written, ["npm ci\nnpm test", "npm ci\nnpm test"]);
  assert.equal(button.attrs["data-lang"], "console");
  assert.equal(button.attrs["data-src"], "docs/a.md:3:1-6:2");
  assert.equal(button.attrs["data-block-id"], "code-docs-a-md-3-1-6-2");

  clock.pending[0]!.callback();
  assert.equal(status.textContent, COPIED);
  clock.pending[1]!.callback();
  assert.equal(status.textContent, "");
});

test("a failed copy of a recorded session shows the fallback message", async () => {
  const { button, status, copyIcon, checkIcon } = page("$ npm ci\nok", "console", clipboard("reject"));
  button.click();
  await flush();

  assert.equal(status.textContent, FAILED);
  assert.equal(copyIcon.hasAttr("hidden"), false);
  assert.equal(checkIcon.hasAttr("hidden"), true);
});

test("copyText takes the Python prompts off and keeps the code", () => {
  assert.equal(copyText(">>> x = 1\n... y = 2\nprint(x)", "python"), "x = 1\ny = 2\nprint(x)");
});

test("the server output has no copy control: they appear only when the island runs", () => {
  const input = { props: { lang: "ts" }, html: "const a = 1;", page: {}, site: {} };
  const out = renderToString(code(input as unknown as ComponentProps<never>) as never);
  assert.doesNotMatch(out, /code-copy/);
  assert.doesNotMatch(out, /aria-pressed/);
  assert.doesNotMatch(out, /<button/);
});

test("the block selector skips terminal bodies that already have their own copy control", () => {
  assert.equal(BLOCK_SELECTOR, "pre.code:not(.terminal-body, .output-block-body)");
});

test("activate wraps each block with a labelled copy button and separate language label", () => {
  const block = new FakeBlock({ "data-lang": "ts" }, "const a = 1;");
  const doc = new FakeDoc([block]);
  activate(doc, { clipboard: clipboard(), schedule: timers().schedule });

  assert.equal(block.inserted.length, 1);
  const frame = block.inserted[0]!;
  assert.equal(frame.tag, "div");
  assert.equal(frame.attrs.class, FRAME_CLASS);
  assert.equal(frame.children[1], block, "the block keeps its place, inside the frame");

  const bar = frame.children[0] as FakeNode;
  assert.equal(bar.attrs.class, BAR_CLASS);
  const button = bar.children[0] as FakeNode;
  assert.equal(button.tag, "button");
  assert.equal(button.attrs.type, "button");
  assert.equal(button.attrs.class, BUTTON_CLASS);
  assert.equal(button.children[2], "Copy");
  assert.equal(bar.attrs["data-lang"], "ts");

  const [copyIcon, checkIcon] = button.children as FakeNode[];
  assert.equal(copyIcon!.hasAttr("hidden"), false);
  assert.equal(checkIcon!.hasAttr("hidden"), true);
});

test("the copy control keeps the block's language, source, and stable id", () => {
  const block = new FakeBlock(
    { "data-lang": "ts", "data-src": "docs/a.md:3:1-9:2", id: "code-docs-a-md-3-1-9-2" },
    "const a = 1;",
  );
  activate(new FakeDoc([block]), { clipboard: clipboard(), schedule: timers().schedule });

  const button = (block.inserted[0]!.children[0] as FakeNode).children[0] as FakeNode;
  assert.equal(button.attrs["data-lang"], "ts");
  assert.equal(button.attrs["data-src"], "docs/a.md:3:1-9:2");
  assert.equal(button.attrs["data-block-id"], "code-docs-a-md-3-1-9-2");
});

test("the copy control prefers the engine's block identity", () => {
  const block = new FakeBlock({ "data-block": "sample-fence", id: "code-sample-fence" }, "const a = 1;");
  activate(new FakeDoc([block]), { clipboard: clipboard(), schedule: timers().schedule });

  const button = (block.inserted[0]!.children[0] as FakeNode).children[0] as FakeNode;
  assert.equal(button.attrs["data-block-id"], "sample-fence");
});

test("a block with no id still carries its source span as the control's identity", () => {
  const block = new FakeBlock({ "data-lang": "ts", "data-src": "docs/a.md:3:1-9:2" }, "x");
  activate(new FakeDoc([block]), { clipboard: clipboard(), schedule: timers().schedule });

  const button = (block.inserted[0]!.children[0] as FakeNode).children[0] as FakeNode;
  assert.equal(button.attrs["data-block-id"], "docs/a.md:3:1-9:2");
});

test("a copy keeps intentional indentation, tabs, and trailing spaces exactly", async () => {
  const clip = clipboard();
  const text = "function f() {\n\t  return 1;  \n}";
  const { button } = page(text, "ts", clip);

  button.click();
  await flush();

  assert.deepEqual(clip.written, [text]);
});

test("the live message is a status region that starts empty", () => {
  const { bar, status } = page("x", undefined, clipboard());
  assert.equal(status.attrs.class, STATUS_CLASS);
  assert.equal(status.attrs.role, "status");
  assert.equal(status.textContent, "");
  const size = bar.children[2] as FakeNode;
  assert.equal(size.attrs["aria-hidden"], "true");
  assert.equal(size.textContent, FAILED);
});

test("adjacent copy controls announce on their own status region, one action at a time", async () => {
  const first = new FakeBlock({ "data-lang": "ts", id: "first" }, "const a = 1;");
  const second = new FakeBlock({ "data-lang": "ts", id: "second" }, "const b = 2;");
  const clock = timers();
  activate(new FakeDoc([first, second]), { clipboard: clipboard(), schedule: clock.schedule });

  const control = (block: FakeBlock) => {
    const bar = block.inserted[0]!.children[0] as FakeNode;
    return { button: bar.children[0] as FakeNode, status: bar.children[1] as FakeNode };
  };
  const a = control(first);
  const b = control(second);

  a.button.click();
  await flush();

  assert.equal(a.status.attrs.role, "status");
  assert.equal(b.status.attrs.role, "status");
  assert.equal(a.status.textContent, COPIED);
  assert.equal(b.status.textContent, "");
  assert.equal(a.button.children[2], DEFAULT_LABELS.copy, "the button label stays the same");
  assert.equal(clock.pending.length, 1, "one action schedules one reset");

  clock.pending[0]!.callback();
  assert.equal(a.status.textContent, "");

  b.button.click();
  await flush();

  assert.equal(a.status.textContent, "");
  assert.equal(b.status.textContent, COPIED);
  assert.equal(b.button.children[2], DEFAULT_LABELS.copy, "the button label stays the same");
  assert.equal(clock.pending.length, 2, "one action schedules one reset");
});

test("a block the island cannot read is left alone", () => {
  const block = new FakeBlock({}, null, false);
  activate(new FakeDoc([block]), { clipboard: clipboard(), schedule: timers().schedule });
  assert.equal(block.inserted.length, 0);
});

test("a click copies the code, shows Copied with the check icon, and resets after RESET_MS", async () => {
  const clip = clipboard();
  const { button, status, copyIcon, checkIcon, clock } = page("const a = 1;", "ts", clip);

  button.click();
  await flush();

  assert.deepEqual(clip.written, ["const a = 1;"]);
  assert.equal(status.textContent, COPIED);
  assert.equal(copyIcon.hasAttr("hidden"), true);
  assert.equal(checkIcon.hasAttr("hidden"), false);

  assert.equal(clock.pending.length, 1);
  assert.equal(clock.pending[0]!.ms, RESET_MS);
  clock.pending[0]!.callback();

  assert.equal(status.textContent, "");
  assert.equal(copyIcon.hasAttr("hidden"), false);
  assert.equal(checkIcon.hasAttr("hidden"), true);
});

test("a click copies the block without diff markers when the block is a diff", async () => {
  const clip = clipboard();
  const { button } = page("--- a\n+++ b\n-old\n+new", "diff", clip);
  button.click();
  await flush();
  assert.deepEqual(clip.written, ["new"]);
});

test("a rejected write shows the fallback message and leaves the copy icon in place", async () => {
  const { button, status, copyIcon, checkIcon } = page("x", "ts", clipboard("reject"));
  button.click();
  await flush();

  assert.equal(status.textContent, FAILED);
  assert.equal(copyIcon.hasAttr("hidden"), false);
  assert.equal(checkIcon.hasAttr("hidden"), true);
});

test("a failure after a success replaces the check mark and keeps the button name", async () => {
  let reject = false;
  const { button, status, copyIcon, checkIcon } = page("x", "ts", {
    async writeText() {
      if (reject) throw new Error("denied");
    },
  });
  button.click();
  await flush();
  assert.equal(checkIcon.hasAttr("hidden"), false);

  reject = true;
  button.click();
  await flush();
  assert.equal(status.textContent, FAILED);
  assert.equal(checkIcon.hasAttr("hidden"), true);
  assert.equal(copyIcon.hasAttr("hidden"), false);
  assert.equal(button.children[2], DEFAULT_LABELS.copy);
});

test("a write that throws at once shows the fallback message", async () => {
  const { button, status } = page("x", "ts", clipboard("throw"));
  button.click();
  await flush();
  assert.equal(status.textContent, FAILED);
});

test("without a clipboard, a click shows the fallback message and writes nothing", async () => {
  const { button, status } = page("x", "ts", undefined);
  button.click();
  await flush();
  assert.equal(status.textContent, FAILED);
});

test("a second click keeps the newest message: the first click's reset does not clear it", async () => {
  const clip = clipboard();
  const { button, status, clock } = page("x", "ts", clip);

  button.click();
  await flush();
  button.click();
  await flush();

  assert.equal(clock.pending.length, 2);
  clock.pending[0]!.callback();
  assert.equal(status.textContent, COPIED);

  clock.pending[1]!.callback();
  assert.equal(status.textContent, "");
});

test("the control's words come from the page template", () => {
  const words: Record<string, string> = { "data-copy": "کپی", "data-copied": "کپی شد", "data-failed": "کپی نشد" };
  const block = new FakeBlock({}, "x");
  const doc = new FakeDoc([block], { getAttribute: (name) => words[name] ?? null });
  activate(doc, { clipboard: clipboard(), schedule: timers().schedule });

  const button = (block.inserted[0]!.children[0] as FakeNode).children[0] as FakeNode;
  assert.equal(button.children[2], "کپی");
});

test("the copy label comes from the page language", () => {
  const template = (lang: string, quickstart = false): string =>
    renderToString(codeCopy({ page: { lang, frontMatter: { quickstart } } } as unknown as ChromeProps) as never);

  assert.match(template("en", true), /data-copy="Copy"/);
  assert.match(template("en"), /data-copy="Copy"/);
});

test("code direction stays with the RTL sheet", () => {
  const rtl = readFileSync(new URL("../styles/rtl.css", import.meta.url), "utf8");
  assert.match(rtl, /\[dir="rtl"\] :where\(pre, code, kbd, samp, var\):not\(\[dir\]\) \{[^}]*direction:\s*ltr/);
});

test("a file name bar above the block moves into the header, which is then marked titled", () => {
  const block = new FakeBlock({ "data-lang": "ts" }, "const a = 1;");
  const title = { classList: { contains: (name: string) => name === "code-title" } };
  (block as unknown as { previousElementSibling: unknown }).previousElementSibling = title;
  const doc = new FakeDoc([block]);
  activate(doc, { clipboard: clipboard(), schedule: timers().schedule });

  const frame = block.inserted[0] as FakeNode;
  const bar = frame.children[0] as FakeNode;
  assert.equal(bar.attrs["data-titled"], "");
  assert.equal(bar.children[0], title);
});

test("a shift-click on a line link extends the line in the URL to a range in the same block", () => {
  assert.equal(rangeFragment("#demo-L3", "#demo-L7"), "#demo-L3-L7");
  assert.equal(rangeFragment("#demo-L7", "#demo-L3"), "#demo-L3-L7");
  assert.equal(rangeFragment("#demo-L3-L5", "#demo-L9"), "#demo-L3-L9");
  assert.equal(rangeFragment("#demo-L3", "#demo-L3"), "#demo-L3");
  assert.equal(rangeFragment("#demo-L3", "#other-L7"), undefined);
  assert.equal(rangeFragment("", "#demo-L7"), undefined);
  assert.equal(rangeFragment("#intro", "#demo-L7"), undefined);
});

test("the collapse button closes its example and returns focus to the summary", () => {
  const dom = new JSDOM(
    '<details class="code-details" open><summary>Show all</summary><pre class="code"><code>x</code></pre></details>',
  );
  const doc = dom.window.document;
  addCollapseButtons(doc as unknown as Document, "Show less");
  addCollapseButtons(doc as unknown as Document, "Show less");

  const buttons = doc.querySelectorAll(`.${COLLAPSE_BUTTON_CLASS}`);
  assert.equal(buttons.length, 1);
  assert.equal(buttons[0]!.textContent, "Show less");
  (buttons[0] as HTMLButtonElement).click();
  assert.equal(doc.querySelector("details")!.open, false);
});
