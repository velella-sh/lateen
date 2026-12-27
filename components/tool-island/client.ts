/* The tool island: loads the page's tool module, draws the inputs the module accepts (a file, pasted
 * text, the address fragment), runs it, and shows the working state, a cancel, and the result. The
 * module is pure logic; every control and every word on screen comes from this island, so a tool
 * looks and sounds the same on every site. Progress and the result are written to one live region,
 * and focus moves to the result heading when a result appears. Without JavaScript the server's
 * description and its other way of doing the same thing stay visible.
 *
 * `contract.ts` holds the selectors and types, `result.ts` draws a result, and the browser's I/O
 * (import, object URLs, clipboard) sits in `env` so tests inject each part. */

import {
  APPROVE_SELECTOR,
  CANCEL_SELECTOR,
  COPY_SELECTOR,
  DEFAULT_MAX_INPUT_BYTES,
  FILE_INPUT_SELECTOR,
  FILE_SELECTOR,
  FORM_SELECTOR,
  FRAME_SELECTOR,
  INPUT_PARAM,
  MAX_SHARE_CHARS,
  NETWORK_NOTICE_SELECTOR,
  NOJS_SELECTOR,
  PASTE_INPUT_SELECTOR,
  PASTE_SELECTOR,
  RESULT_SELECTOR,
  ROOT_SELECTOR,
  RUN_SELECTOR,
  STATUS_SELECTOR,
  SUPPORTED_CONTRACT,
  URL_INPUT_SELECTOR,
  URL_SELECTOR,
  type Strings,
  type ToolDocument,
  type ToolElement,
  type ToolEnv,
  type ToolEvent,
  type ToolFile,
} from "./contract.ts";
import { drawResult, isResult, type DrawnResult } from "./result.ts";

export * from "./contract.ts";
export { cellText, columnsOf, drawResult, isResult } from "./result.ts";

type Kind = "file" | "paste" | "url";
type Input = { kind: "file"; name: string; type: string; bytes: Uint8Array } | { kind: "paste"; text: string } | { kind: "url"; value: string };

/** The module a page names, as the island reads it. */
interface LoadedTool {
  contractVersion: number;
  inputs: readonly Kind[];
  accept?: readonly string[];
  maxInputBytes?: number;
  run(input: Input, context: { signal: AbortSignal; data(name: string): Promise<Uint8Array>; fetch?: typeof fetch }): Promise<unknown>;
}

/** The module is its default export, or the named export `tool`. */
export function toolOf(loaded: unknown): LoadedTool | undefined {
  const ns = loaded as { default?: unknown; tool?: unknown } | null;
  const candidate = (ns?.default ?? ns?.tool) as Partial<LoadedTool> | undefined;
  if (typeof candidate !== "object" || candidate === null) return undefined;
  if (typeof candidate.run !== "function" || typeof candidate.contractVersion !== "number") return undefined;
  const inputs = Array.isArray(candidate.inputs) ? candidate.inputs.filter((k): k is Kind => k === "file" || k === "paste" || k === "url") : [];
  return inputs.length === 0 ? undefined : (candidate as LoadedTool);
}

/** The shared input in an address: the fragment, else the `input` parameter. `undefined` when there is none; `null` when it does not decode. */
export function readAddress(hash: string, search: string): string | undefined | null {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  const fromParam = raw === "" ? new URLSearchParams(search).get(INPUT_PARAM) : null;
  if (raw === "" && fromParam === null) return undefined;
  if (raw === "") return fromParam;
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

/** The fragment that shares `text`, or `undefined` when it is too long to put in an address. */
export function fragmentOf(text: string): string | undefined {
  const encoded = encodeURIComponent(text);
  return text === "" || encoded.length > MAX_SHARE_CHARS ? undefined : `#${encoded}`;
}

/** `{name}` placeholders of a message filled from `values`. */
function fill(message: string, values: Record<string, string>): string {
  return message.replace(/\{(\w+)\}/g, (whole, key: string) => values[key] ?? whole);
}

function parseStrings(root: ToolElement): Strings | undefined {
  try {
    return JSON.parse(root.dataset.strings ?? "") as Strings;
  } catch {
    return undefined;
  }
}

/** One tool island: wires its controls and returns a teardown that aborts a run and detaches the listeners. */
function attach(root: ToolElement, doc: ToolDocument, env: ToolEnv): () => void {
  const lifecycle = env.abortController();
  const signal = lifecycle.signal;
  const parsed = parseStrings(root);
  const src = root.dataset.src;
  const found = {
    frame: root.querySelector(FRAME_SELECTOR),
    form: root.querySelector(FORM_SELECTOR),
    status: root.querySelector(STATUS_SELECTOR),
    result: root.querySelector(RESULT_SELECTOR),
    run: root.querySelector(RUN_SELECTOR),
    cancel: root.querySelector(CANCEL_SELECTOR),
    copy: root.querySelector(COPY_SELECTOR),
  };
  const nojs = root.querySelector(NOJS_SELECTOR);
  if (parsed === undefined || src === undefined || Object.values(found).includes(null)) return () => {};
  const strings: Strings = parsed;
  const { frame, form, status, result, run, cancel, copy } = found as { [K in keyof typeof found]: ToolElement };
  const say = (message: string): void => {
    status.textContent = message;
  };
  const dataUrls = ((): Record<string, string> => {
    try {
      return JSON.parse(root.dataset.data ?? "{}") as Record<string, string>;
    } catch {
      return {};
    }
  })();
  const network = root.dataset.network === "true";
  const privateInputs = root.dataset.privateInputs === "true";
  const supported = Number(root.dataset.contract ?? SUPPORTED_CONTRACT);
  const urlField = root.querySelector(URL_INPUT_SELECTOR);
  const networkNotice = root.querySelector(NETWORK_NOTICE_SELECTOR);
  const approve = root.querySelector(APPROVE_SELECTOR);
  const keepPrivate = privateInputs || (network && urlField !== null);

  let tool: LoadedTool | undefined;
  let current: AbortController | undefined;
  let token = 0;
  let chosen: ToolFile | undefined;
  let urls: string[] = [];

  const setRunning = (running: boolean): void => {
    run.disabled = running;
    if (approve !== null) approve.disabled = running;
    cancel.hidden = !running;
  };

  const urlOf = (d: NonNullable<DrawnResult["downloads"]>[number]): string | undefined => {
    const url = env.objectUrl(d.name, d.mediaType, d.text ?? d.bytes ?? "");
    if (url !== undefined) urls.push(url);
    return url;
  };

  const show = (drawn: DrawnResult): void => {
    for (const url of urls) env.revokeUrl(url);
    urls = [];
    const heading = drawResult(doc, result, drawn, strings, urlOf, { lang: doc.documentElement?.lang || "en", now: env.now?.() ?? new Date(), announce: say });
    say(drawn.message);
    heading.focus();
  };

  const fail = (message: string): void => {
    setRunning(false);
    say(message);
  };

  const limitOf = (): number => tool?.maxInputBytes ?? DEFAULT_MAX_INPUT_BYTES;

  async function execute(input: Input, allowNetwork = false): Promise<boolean> {
    if (tool === undefined) return false;
    const bytes = input.kind === "file" ? input.bytes.byteLength : input.kind === "paste" ? new TextEncoder().encode(input.text).byteLength : 0;
    if (bytes > limitOf()) {
      fail(fill(strings.too_large, { max: String(limitOf()) }));
      return false;
    }
    current?.abort();
    const mine = ++token;
    const controller = env.abortController();
    current = controller;
    result.hidden = true;
    setRunning(true);
    say(strings.working);
    try {
      const out = await tool.run(input, {
        signal: controller.signal,
        data: async (name) => {
          const url = dataUrls[name];
          if (url === undefined) throw new Error(`undeclared data file ${name}`);
          return env.readData(url);
        },
        ...(allowNetwork && network && env.fetch !== undefined ? { fetch: env.fetch } : {}),
      });
      if (mine !== token || signal.aborted) return false;
      setRunning(false);
      if (!isResult(out)) {
        say(strings.failed);
        return false;
      }
      show(out);
      return out.status === "ok";
    } catch {
      if (mine !== token || signal.aborted) return false;
      fail(strings.failed);
      return false;
    }
  }

  const share = (text: string): void => {
    const hash = tool?.inputs.includes("url") === true ? fragmentOf(text) : undefined;
    const view = doc.defaultView;
    if (hash === undefined || view === undefined || view === null || view.history === undefined) return;
    view.history.replaceState(null, "", `${view.location.href.split("#")[0] ?? ""}${hash}`);
    copy.hidden = false;
  };

  const runFile = async (allowNetwork: boolean): Promise<void> => {
    if (chosen === undefined) return;
    if (chosen.size > limitOf()) {
      fail(fill(strings.too_large, { max: String(limitOf()) }));
      return;
    }
    const bytes = new Uint8Array(await chosen.arrayBuffer());
    await execute({ kind: "file", name: chosen.name, type: chosen.type, bytes }, allowNetwork);
    copy.hidden = true;
  };

  const submit = async (): Promise<void> => {
    if (tool === undefined) return;
    const pasteField = root.querySelector(PASTE_INPUT_SELECTOR);
    const pasted = pasteField?.value ?? "";
    const urlValue = (urlField?.value ?? "").trim();
    if (chosen !== undefined && tool.inputs.includes("file")) {
      await runFile(false);
    } else if (pasted.trim() !== "" && tool.inputs.includes("paste")) {
      if ((await execute({ kind: "paste", text: pasted }, false)) && !keepPrivate) share(pasted);
      else copy.hidden = true;
    } else if (urlField !== null && urlValue !== "" && tool.inputs.includes("url")) {
      if (network) {
        say(strings.network_required);
        approve?.focus();
      } else if (await execute({ kind: "url", value: urlValue }, false)) {
        share(urlValue);
      } else {
        copy.hidden = true;
      }
    } else {
      say(strings.no_input);
    }
  };

  const approveRun = async (): Promise<void> => {
    if (tool === undefined) return;
    const pasteField = root.querySelector(PASTE_INPUT_SELECTOR);
    const pasted = pasteField?.value ?? "";
    const urlValue = (urlField?.value ?? "").trim();
    if (tool.inputs.includes("url") && urlField !== null) {
      if (urlValue === "") {
        say(strings.no_input);
        urlField.focus();
        return;
      }
      if (await execute({ kind: "url", value: urlValue }, true)) share(urlValue);
      else copy.hidden = true;
    } else if (chosen !== undefined && tool.inputs.includes("file")) {
      await runFile(true);
    } else if (pasted.trim() !== "" && tool.inputs.includes("paste")) {
      await execute({ kind: "paste", text: pasted }, true);
      copy.hidden = true;
    } else {
      say(strings.no_input);
    }
  };

  const choose = (file: ToolFile | undefined): void => {
    chosen = file;
    if (file !== undefined) say(fill(strings.file_chosen, { name: file.name }));
  };

  function start(loaded: LoadedTool): void {
    tool = loaded;
    const has = (kind: Kind): boolean => loaded.inputs.includes(kind);
    const fileBox = root.querySelector(FILE_SELECTOR);
    const fileField = root.querySelector(FILE_INPUT_SELECTOR);
    const pasteBox = root.querySelector(PASTE_SELECTOR);
    const urlNote = root.querySelector(URL_SELECTOR);
    if (fileBox !== null) fileBox.hidden = !has("file");
    if (pasteBox !== null) pasteBox.hidden = !has("paste");
    if (urlNote !== null) urlNote.hidden = !(has("url") && (urlField !== null || (!has("file") && !has("paste"))));
    if (networkNotice !== null) networkNotice.hidden = !network;
    if (approve !== null) approve.hidden = !network;
    run.hidden = !(has("file") || has("paste"));
    if (fileField !== null && loaded.accept !== undefined) fileField.setAttribute("accept", loaded.accept.join(","));
    if (nojs !== null) nojs.hidden = true;
    frame.hidden = false;

    form.addEventListener("submit", (event: ToolEvent) => {
      event.preventDefault();
      void submit();
    }, { signal });
    approve?.addEventListener("click", () => {
      void approveRun();
    }, { signal });
    cancel.addEventListener("click", () => {
      if (current === undefined) return;
      token++;
      current.abort();
      current = undefined;
      setRunning(false);
      say(strings.cancelled);
      (!run.hidden ? run : approve ?? run).focus();
    }, { signal });
    copy.addEventListener("click", () => {
      const clipboard = env.clipboard;
      const href = doc.defaultView?.location.href ?? "";
      if (clipboard === undefined) return say(strings.copy_failed);
      clipboard.writeText(href).then(
        () => say(strings.copied),
        () => say(strings.copy_failed),
      );
    }, { signal });
    fileField?.addEventListener("change", () => choose(fileField.files?.[0]), { signal });
    for (const type of ["dragenter", "dragover"]) fileBox?.addEventListener(type, (event: ToolEvent) => {
      event.preventDefault();
      fileBox.classList.add("is-dragging");
    }, { signal });
    for (const type of ["dragleave", "drop"]) fileBox?.addEventListener(type, () => fileBox.classList.remove("is-dragging"), { signal });
    fileBox?.addEventListener("drop", (event: ToolEvent) => {
      event.preventDefault();
      const file = event.dataTransfer?.files?.[0];
      if (file !== undefined) choose(file);
    }, { signal });

    const handleAddress = (autoRun: boolean): void => {
      const view = doc.defaultView;
      const shared = view === undefined || view === null ? undefined : readAddress(view.location.hash, view.location.search);
      if (shared === null) {
        say(strings.bad_fragment);
        copy.hidden = true;
      } else if (shared !== undefined) {
        const pasteField = root.querySelector(PASTE_INPUT_SELECTOR);
        if (urlField !== null) urlField.value = shared;
        else if (pasteField !== null && has("paste") && !keepPrivate) pasteField.value = shared;
        if (autoRun) {
          void execute({ kind: "url", value: shared }, false).then((ok) => {
            copy.hidden = !ok;
          });
        } else {
          copy.hidden = true;
        }
      } else {
        if (urlField !== null) urlField.value = "";
        copy.hidden = true;
      }
    };

    // An address that carries an input runs it at once unless network approval is required.
    if (has("url")) handleAddress(!network);
    doc.defaultView?.addEventListener?.("hashchange", () => {
      if (current !== undefined) {
        token++;
        current.abort();
        current = undefined;
        setRunning(false);
      }
      if (has("url")) handleAddress(!network);
    }, { signal });
  }

  say(strings.loading);
  env.load(src).then(
    (loaded) => {
      if (signal.aborted) return;
      const found = toolOf(loaded);
      if (found === undefined || found.contractVersion > supported) {
        frame.hidden = false;
        form.hidden = true;
        say(strings.unavailable);
        return;
      }
      say("");
      start(found);
    },
    () => {
      if (signal.aborted) return;
      frame.hidden = false;
      form.hidden = true;
      say(strings.unavailable);
    },
  );

  return () => {
    lifecycle.abort();
    current?.abort();
    for (const url of urls) env.revokeUrl(url);
    urls = [];
  };
}

/** Wires every tool island in the document; a page without one does nothing. The teardown undoes them all. */
export function activate(doc: ToolDocument, env: ToolEnv): () => void {
  const teardowns = [...doc.querySelectorAll(ROOT_SELECTOR)].map((root) => attach(root, doc, env));
  return () => {
    for (const teardown of teardowns) teardown();
  };
}

/** The browser's I/O. */
const globals = globalThis as unknown as {
  document?: ToolDocument;
  navigator?: { clipboard?: ToolEnv["clipboard"] };
  fetch?: typeof fetch;
  URL?: { createObjectURL(blob: unknown): string; revokeObjectURL(url: string): void };
  Blob?: new (parts: unknown[], options: { type: string }) => unknown;
};

export const browserEnv: ToolEnv = {
  load: (src) => import(/* @vite-ignore */ src),
  objectUrl: (_name, mediaType, data) => (globals.URL === undefined || globals.Blob === undefined ? undefined : globals.URL.createObjectURL(new globals.Blob([data], { type: mediaType }))),
  revokeUrl: (url) => globals.URL?.revokeObjectURL(url),
  clipboard: globals.navigator?.clipboard,
  fetch: globals.fetch === undefined ? undefined : globals.fetch.bind(globalThis),
  abortController: () => new AbortController(),
  readData: async (url) => {
    const response = await (globals.fetch as typeof fetch)(url);
    if (!response.ok) throw new Error(`data ${url}: ${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
  },
};

// The island runs when the browser loads it; nothing happens in a runtime without a document.
if (globals.document) activate(globals.document, browserEnv);
