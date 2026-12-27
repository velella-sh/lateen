/*
 * The deprecation path of the public theme API (spec/theme-api/v1.md, rules TA-020 and TA-021).
 *
 * A deprecated item keeps working for at least one release. The theme says so once per build, with
 * the replacement and the release that removes it, and the API report carries the same record, so a
 * site's checker and CI read one source. `DEPRECATIONS` is the committed list; `scripts/api-report.ts`
 * copies each record into `api/lateen.api.json`.
 */

import { isRecord } from "./guards.ts";

/** One announced removal. `item` and `replacement` are API item ids such as `option:network.footer`. */
export interface Deprecation {
  /** The deprecated item's id: `<kind>:<name>`. */
  readonly item: string;
  /** The release that deprecated it. */
  readonly since: string;
  /** The release that removes it. At least one release after `since`. */
  readonly removedIn: string;
  /** The item to use instead, when there is one. */
  readonly replacement?: string;
}

/** The old `--palette-*` names and what replaced them (0.2.6 token scheme). */
const PALETTE = ["night", "night-raised", "sail", "sail-soft", "mist", "mist-edge", "foam", "foam-sunk", "shell", "blue", "blue-lift", "ink"];

/** Old CSS custom property to its replacement, from the 0.2.6 upgrade guide's table. */
const TOKEN_ALIASES: readonly (readonly [string, string])[] = [
  ...PALETTE.map((name): [string, string] => [`--${name}`, `--palette-${name}`]),
  ["--background", "--color-canvas"],
  ["--color-background", "--color-canvas"],
  ...["--foreground", "--card-foreground", "--popover-foreground", "--secondary-foreground", "--accent-foreground", "--color-foreground", "--color-card-foreground", "--color-secondary-foreground"].map(
    (name): [string, string] => [name, "--color-text"],
  ),
  ...["--card", "--popover", "--color-card"].map((name): [string, string] => [name, "--color-surface-card"]),
  ["--primary", "--color-brand"],
  ["--color-primary", "--color-brand"],
  ["--primary-foreground", "--color-on-brand"],
  ["--color-primary-foreground", "--color-on-brand"],
  // `--color-muted` was an alias for a surface and is now the muted text role, so it is not listed.
  ...["--secondary", "--muted", "--color-secondary"].map((name): [string, string] => [name, "--color-surface"]),
  ["--muted-foreground", "--color-muted"],
  ["--color-muted-foreground", "--color-muted"],
  ...["--accent", "--field-a", "--field-b", "--glow"].map((name): [string, string] => [name, "--color-brand-subtle"]),
  ["--border", "--color-border"],
  ["--input", "--color-border"],
  ["--ring", "--color-focus"],
  ["--color-ring", "--color-focus"],
  ["--link", "--color-link"],
  ["--radius", "--radius-lg"],
  ["--chart-1", "--chart-cat-1"],
  ["--chart-2", "--chart-cat-2"],
  ["--chart-3", "--chart-cat-3"],
];

/** Every announced removal. The 0.2.6 token aliases were announced for 0.2.7, then 0.2.8 and 0.2.9, and now go in 0.2.10. */
export const DEPRECATIONS: readonly Deprecation[] = TOKEN_ALIASES.map(
  ([old, now]): Deprecation => ({ item: `css-property:${old}`, since: "0.2.6", removedIn: "0.2.10", replacement: `css-property:${now}` }),
);

/** The name part of an item id: `option:network.footer` gives `network.footer`. */
function nameOf(id: string): string {
  return id.slice(id.indexOf(":") + 1);
}

/** The one line a build prints for a deprecated item. */
export function deprecationMessage(deprecation: Deprecation): string {
  const use = deprecation.replacement === undefined ? "" : `; use ${nameOf(deprecation.replacement)} instead`;
  return `Lateen: ${nameOf(deprecation.item)} is deprecated since ${deprecation.since} and will be removed in ${deprecation.removedIn}${use}. See the Stability page.`;
}

/** Says a deprecation once for each item, however often the theme meets it. */
export interface DeprecationWarner {
  /** Prints the item's message the first time; returns whether it printed. */
  warn(deprecation: Deprecation): boolean;
  /** The items already said, in order. */
  readonly said: () => readonly string[];
}

/** A warner that prints through `write` and remembers what it said. */
export function createDeprecationWarner(write: (message: string) => void = (message) => console.warn(message)): DeprecationWarner {
  const said = new Set<string>();
  return {
    warn(deprecation) {
      if (said.has(deprecation.item)) return false;
      said.add(deprecation.item);
      write(deprecationMessage(deprecation));
      return true;
    },
    said: () => [...said],
  };
}

/** The warner of this process. Mizzen builds a site in one process, so it says each item once per build. */
export const buildWarnings: DeprecationWarner = createDeprecationWarner();

function read(options: unknown, path: readonly string[]): unknown {
  let value = options;
  for (const key of path) {
    if (!isRecord(value)) return undefined;
    value = value[key];
  }
  return value;
}

function write(options: Record<string, unknown>, path: readonly string[], value: unknown): Record<string, unknown> {
  const [head, ...rest] = path;
  if (head === undefined) return options;
  if (rest.length === 0) return { ...options, [head]: value };
  const child = options[head];
  return { ...options, [head]: write(isRecord(child) ? child : {}, rest, value) };
}

/**
 * Keeps deprecated options working. For each deprecated `option:` item that the site sets, it warns once
 * and, when the replacement option is not set, copies the value to it. The input is never changed; a
 * site that sets none of them gets the same object back.
 */
export function resolveDeprecatedOptions(
  options: unknown,
  deprecations: readonly Deprecation[] = DEPRECATIONS,
  warner: DeprecationWarner = buildWarnings,
): unknown {
  if (!isRecord(options)) return options;
  let result: Record<string, unknown> = options;
  for (const deprecation of deprecations) {
    if (!deprecation.item.startsWith("option:")) continue;
    const old = nameOf(deprecation.item).split(".");
    const value = read(result, old);
    if (value === undefined) continue;
    warner.warn(deprecation);
    if (deprecation.replacement?.startsWith("option:") !== true) continue;
    const now = nameOf(deprecation.replacement).split(".");
    if (read(result, now) === undefined) result = write(result, now, value);
  }
  return result;
}
