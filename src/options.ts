/*
 * The network block of `theme.options`, validated. A site without a network keeps the defaults below;
 * an unknown value stops the build with a message that names the option, so a typo never silently
 * changes what the network chrome shows.
 */

import { isRecord, optionOf } from "./guards.ts";

export { optionOf } from "./guards.ts";

/** The two places the project switcher can appear. */
export const SWITCHER_POSITIONS = ["header", "footer"] as const;

/** A place the project switcher can appear. */
export type SwitcherPosition = (typeof SWITCHER_POSITIONS)[number];

/** What the network chrome reads from `theme.options.network`. */
export interface NetworkOptions {
  /** Whether the project switcher renders. */
  readonly switcher: boolean;
  /** Whether the network footer renders. */
  readonly footer: boolean;
  /** Whether the search UI offers the entire network. */
  readonly search: boolean;
  /** Where the project switcher renders. */
  readonly position: SwitcherPosition;
}

/** The options a site gets when it sets no `theme.options.network`. */
export const DEFAULT_NETWORK_OPTIONS: NetworkOptions = {
  switcher: true,
  footer: true,
  search: true,
  position: "header",
};

/** An option value the theme cannot use, named by its path in `mizzen.yml`. */
function reject(option: string, expected: string, value: unknown): never {
  throw new Error(`${option} ${expected}; got ${JSON.stringify(value)}.`);
}

/** One on/off option: absent keeps `fallback`, anything but a boolean is rejected. */
function flag(value: unknown, option: string, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  if (typeof value !== "boolean") reject(option, "must be true or false", value);
  return value;
}

/** Resolves an option once per site options object, the way the engine hands one object to every unit. */
function remembered<T>(cache: WeakMap<object, T>, options: unknown, resolve: () => T): T {
  if (!isRecord(options)) return resolve();
  const cached = cache.get(options);
  if (cached !== undefined) return cached;
  const resolved = resolve();
  cache.set(options, resolved);
  return resolved;
}

const networkCache = new WeakMap<object, NetworkOptions>();
const navigationCache = new WeakMap<object, NavigationOptions>();
const imageCache = new WeakMap<object, ImageOptions>();
const tocCache = new WeakMap<object, boolean>();

/**
 * Reads `theme.options.network`: `switcher` and `footer` each turn one part off, and `position` moves
 * the switcher to the header (the default) or the footer. Setting search to false limits search to
 * the current project. A missing block or member keeps its default; an unknown value throws with the
 * `theme.options.network.<key>` path in the message.
 */
export function resolveNetworkOptions(options: unknown): NetworkOptions {
  return remembered(networkCache, options, () => {
    if (!isRecord(options)) return DEFAULT_NETWORK_OPTIONS;
    const network = options.network;
    if (network === undefined) return DEFAULT_NETWORK_OPTIONS;
    if (!isRecord(network)) reject("theme.options.network", "must be an object", network);

    const position = network.position;
    if (position !== undefined && !SWITCHER_POSITIONS.includes(position as SwitcherPosition)) {
      reject("theme.options.network.position", 'must be "header" or "footer"', position);
    }

    return {
      switcher: flag(network.switcher, "theme.options.network.switcher", DEFAULT_NETWORK_OPTIONS.switcher),
      footer: flag(network.footer, "theme.options.network.footer", DEFAULT_NETWORK_OPTIONS.footer),
      search: flag(network.search, "theme.options.network.search", DEFAULT_NETWORK_OPTIONS.search),
      position: (position ?? DEFAULT_NETWORK_OPTIONS.position) as SwitcherPosition,
    };
  });
}

/** What the sidebar reads from `theme.options.navigation`. */
export interface NavigationOptions {
  /** Whether the current page's local sibling pages render under its group. */
  readonly siblings: boolean;
}

/** The navigation options a site gets when it sets no `theme.options.navigation`. */
export const DEFAULT_NAVIGATION_OPTIONS: NavigationOptions = {
  siblings: false,
};

/**
 * Reads `theme.options.navigation`: `siblings` lists the current page's local sibling pages under
 * its group. A missing block, or a missing member, keeps its default; anything else throws.
 */
export function resolveNavigationOptions(options: unknown): NavigationOptions {
  return remembered(navigationCache, options, () => {
    const navigation = optionOf(options, "navigation");
    if (navigation === undefined) return DEFAULT_NAVIGATION_OPTIONS;
    if (!isRecord(navigation)) reject("theme.options.navigation", "must be an object", navigation);
    return {
      siblings: flag(navigation.siblings, "theme.options.navigation.siblings", DEFAULT_NAVIGATION_OPTIONS.siblings),
    };
  });
}

/** The two values of `theme.options.images.zoom`. */
export const IMAGE_ZOOM_MODES = ["off", "auto"] as const;

/** How content images zoom: `off` leaves them alone, `auto` zooms the large ones. */
export type ImageZoomMode = (typeof IMAGE_ZOOM_MODES)[number];

/** What the article body reads from `theme.options.images`. */
export interface ImageOptions {
  /** Whether plain Markdown images wider than the article column open larger in a panel. */
  readonly zoom: ImageZoomMode;
}

/** The image options a site gets when it sets no `theme.options.images`. */
export const DEFAULT_IMAGE_OPTIONS: ImageOptions = { zoom: "off" };

/**
 * Reads `theme.options.images`: `zoom` is `off` (the default) or `auto`. A missing block or member
 * keeps its default; anything else throws with the option path in the message.
 */
export function resolveImageOptions(options: unknown): ImageOptions {
  return remembered(imageCache, options, () => {
    const images = optionOf(options, "images");
    if (images === undefined) return DEFAULT_IMAGE_OPTIONS;
    if (!isRecord(images)) reject("theme.options.images", "must be an object", images);
    const zoom = images.zoom;
    if (zoom !== undefined && !IMAGE_ZOOM_MODES.includes(zoom as ImageZoomMode)) {
      reject("theme.options.images.zoom", 'must be "off" or "auto"', zoom);
    }
    return { zoom: (zoom ?? DEFAULT_IMAGE_OPTIONS.zoom) as ImageZoomMode };
  });
}

/** Every option path the page documents, so the documentation test and the reader see one list. */
export const NETWORK_OPTION_PATHS = [
  "theme.options.network.switcher",
  "theme.options.network.footer",
  "theme.options.network.position",
  "theme.options.network.search",
] as const;

/**
 * Reads `theme.options.toc.collapsible`: whether the side outline gets a button that collapses it.
 * Absent keeps `true`; anything but a boolean throws with the option's path in the message.
 */
export function tocCollapsible(options: unknown): boolean {
  return remembered(tocCache, options, () =>
    flag(optionOf(options, "toc.collapsible"), "theme.options.toc.collapsible", true),
  );
}
