/*
 * Search entry: reveals the header trigger and loads the dialog, Pagefind loader, command palette,
 * and ask agent on the first open (or on load for the search results page, whose list needs the ask
 * panel). A reader who never opens search downloads none of that code or the Pagefind index.
 */

/** The trigger element, as the entry touches it. */
export interface SearchTrigger {
  hidden: boolean;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  addEventListener(type: string, listener: (event: TriggerEvent) => void): void;
  removeEventListener(type: string, listener: (event: TriggerEvent) => void): void;
  click(): void;
}

/** A click on the trigger. */
export interface TriggerEvent {
  preventDefault(): void;
}

/** A keyboard event on the document. */
export interface KeyEvent {
  readonly key?: string | undefined;
  readonly metaKey?: boolean | undefined;
  readonly ctrlKey?: boolean | undefined;
  readonly altKey?: boolean | undefined;
  readonly shiftKey?: boolean | undefined;
  readonly target?: unknown;
  preventDefault(): void;
}

/** The hint inside the trigger. */
export interface KeyHint {
  textContent: string | null;
}

/** Everything the entry reads; tests pass fakes, the browser the globals. */
export interface LazySearchEnv {
  readonly platform: string;
  addEventListener(type: "keydown", listener: (event: KeyEvent) => void): void;
  removeEventListener(type: "keydown", listener: (event: KeyEvent) => void): void;
  /** Loads the dialog bootstrap; called once, on the first open. */
  load(): Promise<unknown>;
  /** True on the search results page, where the ask section fills from the list on load. */
  readonly eager?: boolean | undefined;
}

const TYPING_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

function isTypingTarget(target: unknown): boolean {
  if (target === null || typeof target !== "object") return false;
  const element = target as { tagName?: unknown; isContentEditable?: unknown };
  const tag = typeof element.tagName === "string" ? element.tagName.toUpperCase() : "";
  return TYPING_TAGS.has(tag) || element.isContentEditable === true;
}

function isShortcut(event: KeyEvent, platform: string): boolean {
  if (event.key?.toLowerCase() !== "k" || event.altKey === true || event.shiftKey === true) return false;
  const mac = /mac|iphone|ipad|ipod/i.test(platform);
  return mac ? event.metaKey === true && event.ctrlKey !== true : event.ctrlKey === true && event.metaKey !== true;
}

/** Reveals the trigger, writes its shortcut hint, and opens the dialog after the first activation. */
export function armSearch(trigger: SearchTrigger, hint: KeyHint | null | undefined, env: LazySearchEnv): void {
  let loading: Promise<unknown> | undefined;
  let opened = false;
  const ensureLoaded = (): Promise<unknown> => (loading ??= env.load());
  const href = trigger.getAttribute("href");
  if (href !== null) {
    trigger.setAttribute("role", "button");
    trigger.setAttribute("aria-haspopup", "dialog");
  }
  if (hint !== null && hint !== undefined) hint.textContent = /mac|iphone|ipad|ipod/i.test(env.platform) ? "⌘K" : "Ctrl+K";
  trigger.hidden = false;
  trigger.setAttribute("aria-expanded", "false");

  const detach = (): void => {
    trigger.removeEventListener("click", onClick);
    env.removeEventListener("keydown", onKey);
  };
  function open(): void {
    if (opened) return;
    void ensureLoaded().then(
      () => {
        if (opened) return;
        opened = true;
        detach();
        trigger.click();
      },
      () => {},
    );
  }
  function onClick(event: TriggerEvent): void {
    if (href !== null) event.preventDefault();
    open();
  }
  function onKey(event: KeyEvent): void {
    if (!isShortcut(event, env.platform) || isTypingTarget(event.target)) return;
    event.preventDefault();
    open();
  }
  trigger.addEventListener("click", onClick);
  env.addEventListener("keydown", onKey);

  if (env.eager === true) {
    void ensureLoaded().then(
      () => detach(),
      () => {},
    );
  }
}

interface BrowserDocument {
  querySelector(selector: string): unknown;
  addEventListener(type: "keydown", listener: (event: KeyEvent) => void): void;
  removeEventListener(type: "keydown", listener: (event: KeyEvent) => void): void;
}
declare const document: BrowserDocument;
declare const navigator: { readonly platform: string };

if (typeof document !== "undefined") {
  const dialog = document.querySelector("[data-search]") as {
    querySelector(selector: string): unknown;
  } | null;
  const trigger = document.querySelector("[data-search-open]") as SearchTrigger | null;
  const within = (selector: string): unknown => dialog?.querySelector(selector) ?? null;
  if (
    dialog !== null &&
    trigger !== null &&
    within("[data-search-close]") !== null &&
    within("[data-search-input]") !== null &&
    within("[data-search-results]") !== null &&
    within("[data-search-status]") !== null
  ) {
    armSearch(trigger, document.querySelector("[data-search-open] .search-trigger-key") as KeyHint | null, {
      platform: navigator.platform,
      addEventListener: (type, listener) => document.addEventListener(type, listener),
      removeEventListener: (type, listener) => document.removeEventListener(type, listener),
      load: () => import("./boot.ts"),
      eager: document.querySelector("[data-search-page]") !== null,
    });
  }
}
