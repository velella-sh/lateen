/*
 * TOC scrollspy: marks the heading in view in "On this page". IntersectionObserver only, no scroll listeners.
 * The same island runs the outline's collapse button and, for an outline that lists level 4, the switch
 * that keeps only the branch being read open; both are inert until this script runs, so without it the
 * outline is fully open and the button stays hidden.
 */

/** A rectangle in viewport coordinates. */
export interface TocRect {
  top: number;
  bottom: number;
  height: number;
}

/** Smallest DOM surface the island touches, so hosts and tests can substitute their own. */
export interface TocElement {
  id: string;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  getBoundingClientRect(): TocRect;
  /** The element's text; the island reads a link's and writes the fold's current-section label. */
  textContent?: string | null;
}

/** The scrolling TOC column; revealing a link scrolls this element, never the document. */
export interface TocScroller {
  scrollTop: number;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  getBoundingClientRect(): TocRect;
  contains(element: TocElement): boolean;
  scrollTo(options: { top: number; behavior?: string }): void;
}

/** The collapse button; it ships `hidden` and carries `aria-expanded`. */
export interface TocToggle {
  hidden: boolean;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  addEventListener(type: "click", listener: () => void): void;
  removeEventListener(type: "click", listener: () => void): void;
}

/** The part of `sessionStorage` the island uses. */
export interface TocStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface TocDocument {
  querySelectorAll(selector: string): TocElement[];
  querySelector(selector: string): TocScroller | null;
  getElementById(id: string): TocElement | null;
  location?: { hash: string } | undefined;
}

export interface TocEntry {
  isIntersecting: boolean;
  target: TocElement;
  boundingClientRect: { top: number };
}

export interface TocObserver {
  observe(target: TocElement): void;
  disconnect(): void;
}

export type TocObserverCtor = new (
  callback: (entries: readonly TocEntry[]) => void,
  options?: { rootMargin?: string; threshold?: number },
) => TocObserver;

export type MediaQuery = (query: string) => { matches: boolean };

/** Everything the island reads from the world; tests pass fakes, browsers resolve to globals. */
export interface TocEnv {
  document?: TocDocument;
  IntersectionObserver?: TocObserverCtor;
  matchMedia?: MediaQuery;
  sessionStorage?: TocStorage;
}

/* The phone fold's summary names the section being read; its label stays empty until a heading is current. */
const CURRENT_SELECTOR = "[data-toc-current]";
const LINK_SELECTOR = ".toc a[href^='#'], .toc-fold a[href^='#']";
/* The sticky column is the only part of the TOC that scrolls; the fold is never a reveal target. */
const SCROLLER_SELECTOR = ".toc";
const HEADER_SELECTOR = "[data-site-header]";
const TOGGLE_SELECTOR = "[data-toc-toggle]";
/* The reader's choice for this browser session; "1" means collapsed. */
const STORAGE_KEY = "lateen:toc-collapsed";
const REDUCED = "(prefers-reduced-motion: reduce)";
/* The band runs from below the sticky header to the top half of the viewport; a heading in it is in view. */
const BAND_BOTTOM = "-50%";

const globals = globalThis as unknown as {
  document?: TocDocument;
  IntersectionObserver?: TocObserverCtor;
  matchMedia?: MediaQuery;
  sessionStorage?: TocStorage;
};

/** Storage is optional: a private window or a blocked store throws, and the outline then just opens. */
function remembered(storage: TocStorage | undefined): { read(): boolean; write(collapsed: boolean): void } {
  return {
    read() {
      try {
        return storage?.getItem(STORAGE_KEY) === "1";
      } catch {
        return false;
      }
    },
    write(collapsed) {
      try {
        storage?.setItem(STORAGE_KEY, collapsed ? "1" : "0");
      } catch {
        /* the choice then lasts for this page only */
      }
    },
  };
}

/** Wires the collapse button: reveals it, restores the session's choice, and keeps `aria-expanded` true to the state. */
function collapse(document: TocDocument, storage: TocStorage | undefined): () => void {
  const toggles = Array.from(document.querySelectorAll(TOGGLE_SELECTOR) as unknown as Iterable<TocToggle>);
  const panel = document.querySelector(SCROLLER_SELECTOR);
  if (toggles.length === 0 || !panel) return () => {};
  /* The Page tools row is the control while the outline is open; the outline's own button then only
     shows the way back from the rail. */
  if (toggles.some((toggle) => toggle.getAttribute("data-toc-toggle") === "tools")) panel.setAttribute("data-toc-tools", "");
  const memory = remembered(storage);

  const apply = (collapsed: boolean) => {
    if (collapsed) panel.setAttribute("data-collapsed", "");
    else panel.removeAttribute("data-collapsed");
    for (const toggle of toggles) toggle.setAttribute("aria-expanded", collapsed ? "false" : "true");
  };
  let collapsed = memory.read();
  const onClick = () => {
    collapsed = !collapsed;
    apply(collapsed);
    memory.write(collapsed);
  };

  apply(collapsed);
  for (const toggle of toggles) {
    toggle.hidden = false;
    toggle.addEventListener("click", onClick);
  }
  return () => {
    for (const toggle of toggles) toggle.removeEventListener("click", onClick);
  };
}

/** Marks the heading in view and runs the collapse button; returns a stop function. */
export default function scrollspy(env: TocEnv = {}): () => void {
  const document = env.document ?? globals.document;
  const stopCollapse = document ? collapse(document, env.sessionStorage ?? globals.sessionStorage) : () => {};
  const stopSpy = spy(env);
  return () => {
    stopCollapse();
    stopSpy();
  };
}

function spy(env: TocEnv): () => void {
  const off = () => {};
  const document = env.document ?? globals.document;
  const Observer = env.IntersectionObserver ?? globals.IntersectionObserver;
  const matchMedia = env.matchMedia ?? globals.matchMedia;
  if (!document || !Observer) return off;

  const byId = new Map<string, TocElement[]>();
  for (const link of document.querySelectorAll(LINK_SELECTOR)) {
    const id = link.getAttribute("href")?.slice(1);
    if (!id) continue;
    const group = byId.get(id) ?? [];
    group.push(link);
    byId.set(id, group);
  }
  if (byId.size === 0) return off;

  const headings: TocElement[] = [];
  for (const id of byId.keys()) {
    const heading = document.getElementById(id);
    if (heading) headings.push(heading);
  }
  if (headings.length === 0) return off;

  const scroller = document.querySelector(SCROLLER_SELECTOR);
  // A level-4 outline opens only the branch being read; the stylesheet follows `aria-current`.
  if (scroller?.getAttribute("data-toc-deep") != null) scroller.setAttribute("data-toc-branch", "");
  const header = document.querySelector(HEADER_SELECTOR);
  const headerHeight = Math.max(0, Math.round(header?.getBoundingClientRect().height ?? 0));

  const labels = document.querySelectorAll(CURRENT_SELECTOR);
  const inBand = new Set<string>();
  let active: string | null = null;
  let stopped = false;

  /** True unless a host or the reader asks for reduced motion; without matchMedia, no motion is assumed. */
  const reduced = () => matchMedia?.(REDUCED)?.matches ?? true;

  /** Keeps the active link visible by scrolling the TOC column alone; the document never moves. */
  const reveal = (link: TocElement) => {
    if (!scroller) return;
    const box = scroller.getBoundingClientRect();
    if (box.bottom <= box.top) return; // hidden or empty column
    const rect = link.getBoundingClientRect();
    let delta = 0;
    if (rect.top < box.top) delta = rect.top - box.top;
    else if (rect.bottom > box.bottom) delta = rect.bottom - box.bottom;
    if (delta === 0) return;
    scroller.scrollTo({ top: scroller.scrollTop + delta, behavior: reduced() ? "auto" : "smooth" });
  };

  const mark = (id: string | null) => {
    if (id === active) return;
    if (active !== null) {
      for (const link of byId.get(active) ?? []) link.removeAttribute("aria-current");
    }
    active = id;
    const group = id === null ? undefined : byId.get(id);
    const name = group?.[0]?.textContent?.trim() ?? "";
    for (const label of labels) label.textContent = name;
    if (id === null || !group) return;
    for (const link of group) link.setAttribute("aria-current", "true");
    const target = group.find((link) => scroller?.contains(link) === true);
    if (target) reveal(target);
  };

  /** The id the reader asked for on arrival, so a deep link is marked before the first observation. */
  const fragment = (): string | null => {
    const hash = document.location?.hash ?? "";
    if (!hash.startsWith("#")) return null;
    let id = hash.slice(1);
    try {
      id = decodeURIComponent(id);
    } catch {
      /* a malformed escape keeps the raw fragment */
    }
    return byId.has(id) ? id : null;
  };
  const observer = new Observer((entries) => {
    if (stopped) return;
    for (const entry of entries) {
      if (entry.isIntersecting) inBand.add(entry.target.id);
      else inBand.delete(entry.target.id);
    }
    const visible = headings.findLast((heading) => inBand.has(heading.id));
    // During a long section, keep its heading active after it has scrolled past the header.
    mark((visible ?? headings.findLast((heading) => heading.getBoundingClientRect().bottom <= headerHeight))?.id ?? null);
  }, { rootMargin: `-${headerHeight}px 0px ${BAND_BOTTOM} 0px` });

  for (const heading of headings) observer.observe(heading);
  mark(fragment());

  return () => {
    stopped = true;
    observer.disconnect();
  };
}

/** Runs on import in a real browser; hosts without a document or IntersectionObserver stay inert. */
if (globals.document && globals.IntersectionObserver) scrollspy();
