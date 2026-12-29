/* The tool island's shared names: the selectors the server markup and the island agree on, the
 * limits, and the small structural types the island reads. Nothing here names a DOM global, so the
 * island runs against a test document the same way it runs in a browser. */

/** The Markdown directive this component handles: `::tool-island{title="Check a file"}`. */
export const directive = "tool-island";

/** The tool contract version this theme draws results for. A module that declares a newer one is refused. */
export const SUPPORTED_CONTRACT = 1;

/** Largest fragment the page writes back to the address; a longer input is not shared. */
export const MAX_SHARE_CHARS = 2000;

/** Default largest input, in bytes, when the module names none. */
export const DEFAULT_MAX_INPUT_BYTES = 1_048_576;

/** The query parameter a shared input may use instead of the fragment. */
export const INPUT_PARAM = "input";

export const ROOT_SELECTOR = "[data-tool-island]";
export const NOJS_SELECTOR = "[data-tool-nojs]";
export const FRAME_SELECTOR = "[data-tool-frame]";
export const FORM_SELECTOR = "[data-tool-form]";
export const FILE_SELECTOR = "[data-tool-file]";
export const FILE_INPUT_SELECTOR = "[data-tool-file-input]";
export const PASTE_SELECTOR = "[data-tool-paste]";
export const PASTE_INPUT_SELECTOR = "[data-tool-paste-input]";
export const URL_SELECTOR = "[data-tool-url]";
export const URL_INPUT_SELECTOR = "[data-tool-url-input]";
export const NETWORK_NOTICE_SELECTOR = "[data-tool-network-notice]";
export const APPROVE_SELECTOR = "[data-tool-approve]";
export const RUN_SELECTOR = "[data-tool-run]";
export const CANCEL_SELECTOR = "[data-tool-cancel]";
export const COPY_SELECTOR = "[data-tool-copy]";
export const STATUS_SELECTOR = "[data-tool-status]";
export const RESULT_SELECTOR = "[data-tool-result]";

/** The messages the island says, in the page language; the server writes them as one JSON `data-strings`. */
export const STRING_KEYS = [
  "loading",
  "unavailable",
  "working",
  "cancelled",
  "failed",
  "too_large",
  "bad_fragment",
  "no_input",
  "result_heading",
  "download_heading",
  "download",
  "summary",
  "link",
  "copied",
  "copy_failed",
  "file_chosen",
  "network_required",
  "month",
  "month_counts",
  "tree",
  "state",
] as const;

export type StringKey = (typeof STRING_KEYS)[number];
export type Strings = Readonly<Record<StringKey, string>>;

/** The part of an element the island reads and writes. */
export interface ToolElement {
  hidden: boolean;
  disabled?: boolean;
  textContent: string | null;
  className: string;
  value?: string;
  files?: ArrayLike<ToolFile> | null;
  dataset: Record<string, string | undefined>;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  append(...nodes: Array<ToolElement | string>): void;
  replaceChildren(...nodes: Array<ToolElement | string>): void;
  focus(): void;
  click(): void;
  querySelector(selector: string): ToolElement | null;
  addEventListener(type: string, listener: (event: ToolEvent) => void, options?: { signal?: AbortSignal }): void;
  classList: { add(name: string): void; remove(name: string, ...rest: string[]): void; toggle(name: string, force?: boolean): boolean };
}

export interface ToolEvent {
  preventDefault(): void;
  dataTransfer?: { files?: ArrayLike<ToolFile> | null } | null;
}

export interface ToolFile {
  readonly name: string;
  readonly type: string;
  readonly size: number;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export interface ToolLocation {
  href: string;
  hash: string;
  search: string;
}

export interface ToolDocument {
  defaultView?: {
    location: ToolLocation;
    history?: { replaceState(state: unknown, title: string, url: string): void };
    addEventListener?(type: string, listener: (event: ToolEvent) => void, options?: { signal?: AbortSignal }): void;
  } | null;
  documentElement?: { lang: string } | null;
  createElement(tag: string): ToolElement;
  querySelectorAll(selector: string): Iterable<ToolElement>;
}

/** What the island needs from the browser, so a test can inject each part. */
export interface ToolEnv {
  /** Imports the tool module at `src`. */
  load(src: string): Promise<unknown>;
  /** A URL for a file the reader may save, or `undefined` when the browser cannot make one. */
  objectUrl(name: string, mediaType: string, data: string | Uint8Array): string | undefined;
  revokeUrl(url: string): void;
  clipboard?: { writeText(text: string): Promise<void> } | undefined;
  /** Fetch passed to a module of a page that declares `network: true`. */
  fetch?: typeof fetch | undefined;
  /** Starts a cancellable run. */
  abortController(): AbortController;
  /** Reads a declared data file, by name, from the URL the engine hashed. */
  readData(url: string): Promise<Uint8Array>;
  /** The current date, which the time slider starts at; the system clock when absent. */
  now?(): Date;
}
