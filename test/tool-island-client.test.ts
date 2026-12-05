// The tool island's states, against the fixture's page and its mock logic module (#1266): inputs,
// working and cancel, the result records, errors, the address fragment, downloads, and focus.
import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { activate, fragmentOf, readAddress, toolOf, type ToolDocument, type ToolEnv } from "../components/tool-island/client.ts";
import { build } from "./integration-helpers.ts";

const site = build("tool-island");
const html = site.html("/counter/");
const forecastHtml = site.html("/forecast/");
const counter = (await import("../fixtures/tool-island/tool/counter.ts")).default;

interface Harness {
  dom: JSDOM;
  doc: Document;
  teardown: () => void;
  saved: string[];
  revoked: string[];
  $<T extends Element = HTMLElement>(selector: string): T;
}

async function open(
  hash = "",
  loaded: unknown = { default: counter },
  options: { clipboard?: ToolEnv["clipboard"]; pageHtml?: string; url?: string; fetch?: ToolEnv["fetch"] } = {},
): Promise<Harness> {
  const dom = new JSDOM(options.pageHtml ?? html, { url: `${options.url ?? "https://example.com/counter/"}${hash}`, pretendToBeVisual: true });
  const saved: string[] = [];
  const revoked: string[] = [];
  const env: ToolEnv = {
    load: async () => loaded,
    objectUrl: (name) => {
      saved.push(name);
      return `blob:test/${name}`;
    },
    revokeUrl: (url) => revoked.push(url),
    clipboard: options.clipboard,
    fetch: options.fetch,
    abortController: () => new dom.window.AbortController(),
    readData: async () => new Uint8Array(),
  };
  const doc = dom.window.document;
  const teardown = activate(doc as unknown as ToolDocument, env);
  await settle(dom);
  return { dom, doc, teardown, saved, revoked, $: <T extends Element = HTMLElement>(s: string) => doc.querySelector(s) as unknown as T };
}

const settle = (dom: JSDOM, ms = 20) => new Promise<void>((resolve) => dom.window.setTimeout(resolve, ms));

async function paste(h: Harness, text: string, ms = 20): Promise<void> {
  h.$<HTMLTextAreaElement>("[data-tool-paste-input]").value = text;
  h.$<HTMLFormElement>("[data-tool-form]").dispatchEvent(new h.dom.window.Event("submit", { cancelable: true }));
  await settle(h.dom, ms);
}

const status = (h: Harness) => h.$("[data-tool-status]").textContent;

test("a module that loads shows the inputs it accepts and hides the no-JavaScript note", async () => {
  const h = await open();
  assert.equal(h.$("[data-tool-frame]").hidden, false);
  assert.equal(h.$("[data-tool-nojs]").hidden, true);
  assert.equal(h.$("[data-tool-file]").hidden, false);
  assert.equal(h.$("[data-tool-paste]").hidden, false);
  assert.equal(h.$("[data-tool-file-input]").getAttribute("accept"), ".txt,text/plain");
  h.teardown();
});

test("a module that cannot load leaves the other way visible and says so", async () => {
  for (const loaded of [{}, { default: { ...counter, contractVersion: 2 } }, { default: { ...counter, inputs: [] } }]) {
    const h = await open("", loaded);
    assert.equal(h.$("[data-tool-nojs]").hidden, false);
    assert.equal(h.$("[data-tool-form]").hidden, true);
    assert.equal(status(h), "The tool could not be loaded.");
    h.teardown();
  }
  assert.equal(toolOf({ default: counter })?.inputs.length, 3);
});

test("pasted text runs, shows a summary, grouped tables with source links, and a file to save, and moves focus to the heading", async () => {
  const h = await open();
  await paste(h, "the sea and sailing ships");
  const result = h.$("[data-tool-result]");
  assert.equal(result.hidden, false);
  assert.equal(status(h), "Counted 5 words.");
  assert.deepEqual([...result.querySelectorAll(".stat-strip .stat-value")].map((n) => n.textContent), ["5", "3", "2"]);
  assert.deepEqual([...result.querySelectorAll("caption")].map((n) => n.textContent), ["Up to 3 letters", "4 letters or more"]);
  assert.equal(result.querySelectorAll("tbody tr").length, 5);
  const link = result.querySelector("td a");
  assert.equal(link?.getAttribute("href"), "https://example.com/words/the");
  assert.equal(link?.getAttribute("rel"), "noopener noreferrer");
  assert.equal(result.querySelector(".tool-island-downloads a")?.getAttribute("download"), "words.csv");
  assert.deepEqual(h.saved, ["words.csv"]);
  const heading = h.$("h3");
  assert.equal(h.doc.activeElement, heading, "focus moves to the result heading");
  assert.equal(heading.getAttribute("tabindex"), "-1");
  h.teardown();
});

test("a result with no data or an error shows its message and no table", async () => {
  const h = await open();
  await paste(h, "this has a problem");
  assert.match(h.$("[data-tool-result]").innerHTML, /tool-island-message-error/);
  assert.equal(h.$("[data-tool-result]").querySelector("table"), null);
  const none = await open("#%20");
  assert.match(none.$("[data-tool-result]").innerHTML, /tool-island-message-no-data/);
  assert.equal(status(none), "The text has no words.");
  h.teardown();
  none.teardown();
});

test("a module that throws gives a plain error and leaves the form usable", async () => {
  const h = await open();
  await paste(h, "boom");
  assert.equal(status(h), "The tool stopped with an error. Check the input and try again.");
  assert.equal(h.$<HTMLButtonElement>("[data-tool-run]").disabled, false);
  assert.equal(h.$("[data-tool-cancel]").hidden, true);
  h.teardown();
});

test("working shows cancel, announces it, and cancel stops the run without a result", async () => {
  const h = await open();
  await paste(h, "slow", 5);
  assert.equal(status(h), "Working…");
  assert.equal(h.$("[data-tool-cancel]").hidden, false);
  assert.equal(h.$<HTMLButtonElement>("[data-tool-run]").disabled, true);
  h.$("[data-tool-cancel]").click();
  assert.equal(status(h), "Cancelled. Nothing was changed.");
  assert.equal(h.$("[data-tool-cancel]").hidden, true);
  assert.equal(h.$("[data-tool-result]").hidden, true);
  assert.equal(h.doc.activeElement, h.$("[data-tool-run]"));
  h.teardown();
});

test("an empty form asks for input, and an input over the limit is refused before the run", async () => {
  const h = await open();
  await paste(h, "   ");
  assert.equal(status(h), "Add a file or some text first.");
  await paste(h, "x".repeat(70000));
  assert.match(status(h), /larger than the limit of 65536 bytes/);
  assert.equal(h.$("[data-tool-result]").hidden, true);
  h.teardown();
});

test("a dropped file runs as a file input", async () => {
  const h = await open();
  const bytes = new TextEncoder().encode("one two three four");
  const file = { name: "n.txt", type: "text/plain", size: bytes.length, arrayBuffer: async () => bytes.buffer };
  const drop = new h.dom.window.Event("drop", { cancelable: true });
  Object.defineProperty(drop, "dataTransfer", { value: { files: [file] } });
  h.$("[data-tool-file]").dispatchEvent(drop);
  assert.equal(status(h), "Selected: n.txt");
  h.$<HTMLFormElement>("[data-tool-form]").dispatchEvent(new h.dom.window.Event("submit", { cancelable: true }));
  await settle(h.dom);
  assert.equal(status(h), "Counted 4 words.");
  h.teardown();
});

test("an input in the fragment runs on load, and a fragment that does not decode is an input error", async () => {
  const shared = await open(`#${encodeURIComponent("wind and waves")}`);
  assert.equal(status(shared), "Counted 3 words.");
  assert.equal(shared.$<HTMLTextAreaElement>("[data-tool-paste-input]").value, "wind and waves");
  assert.equal(shared.$("[data-tool-copy]").hidden, false);
  const bad = await open("#%E0%A4%A");
  assert.equal(status(bad), "The address holds an input that could not be read.");
  assert.equal(bad.$("[data-tool-result]").hidden, true);
  shared.teardown();
  bad.teardown();
});

test("a pasted input is written to the fragment, and copy link copies the address", async () => {
  const copied: string[] = [];
  const h = await open("", { default: counter }, { clipboard: { writeText: async (text) => void copied.push(text) } });
  await paste(h, "a b c");
  assert.equal(h.dom.window.location.hash, `#${encodeURIComponent("a b c")}`);
  assert.equal(h.$("[data-tool-copy]").hidden, false);
  h.$("[data-tool-copy]").click();
  await settle(h.dom);
  assert.deepEqual(copied, ["https://example.com/counter/#a%20b%20c"]);
  assert.equal(status(h), "Link copied.");
  h.teardown();
});

test("a new result revokes the earlier file URLs, and teardown revokes the last", async () => {
  const h = await open();
  await paste(h, "one two");
  await paste(h, "three four");
  assert.equal(h.revoked.length, 1);
  h.teardown();
  assert.equal(h.revoked.length, 2);
});

test("address helpers", () => {
  assert.equal(readAddress("", ""), undefined);
  assert.equal(readAddress("#a%20b", ""), "a b");
  assert.equal(readAddress("", "?input=x%20y"), "x y");
  assert.equal(readAddress("#%E0%A4%A", ""), null);
  assert.equal(fragmentOf(""), undefined);
  assert.equal(fragmentOf("a b"), "#a%20b");
  assert.equal(fragmentOf("x".repeat(3000)), undefined);
});

test("private file and paste inputs stay out of URL and share-link state while public repository selector is shareable", async () => {
  const fetched: string[] = [];
  let sawFetchOnRun = false;
  const tool = {
    ...counter,
    async run(input: { kind: string; text?: string; value?: string }, ctx: { signal: AbortSignal; fetch?: typeof fetch }) {
      sawFetchOnRun = ctx.fetch !== undefined;
      if (input.kind === "url" && ctx.fetch) await ctx.fetch(`https://api.github.com/repos/${input.value}`);
      return counter.run(input as never, ctx);
    },
  };
  const h = await open("", { default: tool }, {
    pageHtml: forecastHtml,
    url: "https://example.com/forecast/",
    fetch: (async (url: string | URL | Request) => {
      fetched.push(String(url));
      return new Response("{}");
    }) as typeof fetch,
  });

  await paste(h, "private notes");
  assert.equal(h.dom.window.location.hash, "");
  assert.equal(h.$("[data-tool-copy]").hidden, true);
  assert.equal(sawFetchOnRun, false);
  assert.deepEqual(fetched, []);

  const bytes = new TextEncoder().encode("private file");
  const file = { name: "secret.txt", type: "text/plain", size: bytes.length, arrayBuffer: async () => bytes.buffer };
  const drop = new h.dom.window.Event("drop", { cancelable: true });
  Object.defineProperty(drop, "dataTransfer", { value: { files: [file] } });
  h.$("[data-tool-file]").dispatchEvent(drop);
  h.$<HTMLFormElement>("[data-tool-form]").dispatchEvent(new h.dom.window.Event("submit", { cancelable: true }));
  await settle(h.dom);
  assert.equal(h.dom.window.location.hash, "");
  assert.equal(h.$("[data-tool-copy]").hidden, true);
  assert.equal(sawFetchOnRun, false);
  assert.deepEqual(fetched, []);

  h.$<HTMLInputElement>("[data-tool-url-input]").value = "velella-sh/offing";
  h.$("[data-tool-approve]").click();
  await settle(h.dom);
  assert.equal(sawFetchOnRun, true);
  assert.deepEqual(fetched, ["https://api.github.com/repos/velella-sh/offing"]);
  assert.equal(h.dom.window.location.hash, `#${encodeURIComponent("velella-sh/offing")}`);
  assert.equal(h.$("[data-tool-copy]").hidden, false);
  h.teardown();
});

test("network tool prefills fragment on load and replacement without running, and approved requests are cancellable", async () => {
  const requests: Array<{ url: string; aborted: boolean }> = [];
  let resolveFetch: (() => void) | undefined;
  const tool = {
    ...counter,
    async run(input: { kind: string; value?: string }, ctx: { signal: AbortSignal; fetch?: typeof fetch }) {
      if (input.kind === "url" && ctx.fetch) {
        await ctx.fetch(`https://api.github.com/repos/${input.value}`, { signal: ctx.signal });
      }
      return counter.run(input as never, ctx);
    },
  };
  const mockFetch = ((url: string | URL | Request, init?: RequestInit) =>
    new Promise<Response>((resolve, reject) => {
      const entry = { url: String(url), aborted: false };
      requests.push(entry);
      init?.signal?.addEventListener("abort", () => {
        entry.aborted = true;
        reject(new Error("aborted"));
      });
      resolveFetch = () => resolve(new Response("{}"));
    })) as typeof fetch;

  const h = await open(`#${encodeURIComponent("velella-sh/offing")}`, { default: tool }, {
    pageHtml: forecastHtml,
    url: "https://example.com/forecast/",
    fetch: mockFetch,
  });

  // Load with fragment prefills selector and makes no request before approval.
  assert.equal(h.$<HTMLInputElement>("[data-tool-url-input]").value, "velella-sh/offing");
  assert.equal(h.$<HTMLTextAreaElement>("[data-tool-paste-input]").value, "");
  assert.equal(requests.length, 0);
  assert.equal(h.$("[data-tool-result]").hidden, true);

  // Submitting form without approval does not run network request.
  h.$<HTMLFormElement>("[data-tool-form]").dispatchEvent(new h.dom.window.Event("submit", { cancelable: true }));
  await settle(h.dom);
  assert.equal(requests.length, 0);
  assert.equal(status(h), "Approve network access before running this input.");

  // Approving starts request; cancel aborts it.
  h.$("[data-tool-approve]").click();
  await settle(h.dom, 5);
  assert.equal(requests.length, 1);
  assert.equal(requests[0]?.url, "https://api.github.com/repos/velella-sh/offing");
  assert.equal(h.$("[data-tool-cancel]").hidden, false);
  h.$("[data-tool-cancel]").click();
  await settle(h.dom);
  assert.equal(requests[0]?.aborted, true);
  assert.equal(status(h), "Cancelled. Nothing was changed.");

  // Approve again, then replace fragment while in flight: aborts in-flight and makes no request for new fragment.
  h.$("[data-tool-approve]").click();
  await settle(h.dom, 5);
  assert.equal(requests.length, 2);
  h.dom.window.location.hash = `#${encodeURIComponent("velella-sh/lateen")}`;
  h.dom.window.dispatchEvent(new h.dom.window.Event("hashchange"));
  await settle(h.dom);
  assert.equal(requests[1]?.aborted, true);
  assert.equal(h.$<HTMLInputElement>("[data-tool-url-input]").value, "velella-sh/lateen");
  assert.equal(requests.length, 2);
  assert.equal(h.$("[data-tool-cancel]").hidden, true);

  // Approve new fragment and let it complete.
  h.$("[data-tool-approve]").click();
  await settle(h.dom, 5);
  assert.equal(requests.length, 3);
  assert.equal(requests[2]?.url, "https://api.github.com/repos/velella-sh/lateen");
  resolveFetch?.();
  await settle(h.dom);
  assert.equal(h.$("[data-tool-result]").hidden, false);
  h.teardown();
});
