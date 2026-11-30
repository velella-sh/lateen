/*
 * Recent searches, kept only in the reader's own browser. Nothing here is sent anywhere, and every
 * storage access is guarded: a browser that blocks or fills its storage leaves the dialog working
 * with no recents and no error.
 */

/** The storage key; the page's own origin keeps one list per site. */
export const RECENT_KEY = "lateen-search-recent";

/** Most queries kept; the list is a shortcut, not a history. */
export const RECENT_LIMIT = 5;

/** The part of `localStorage` this module uses, so tests need no browser. */
export interface RecentStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** The storage the browser offers, or none when reading the property itself throws. */
export function browserStorage(): RecentStorage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

/** The remembered queries, newest first; anything malformed reads as an empty list. */
export function readRecent(storage: RecentStorage | undefined): readonly string[] {
  if (storage === undefined) return [];
  try {
    const value: unknown = JSON.parse(storage.getItem(RECENT_KEY) ?? "[]");
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is string => typeof item === "string" && item.trim() !== "").slice(0, RECENT_LIMIT);
  } catch {
    return [];
  }
}

function write(storage: RecentStorage | undefined, queries: readonly string[]): void {
  if (storage === undefined) return;
  try {
    storage.setItem(RECENT_KEY, JSON.stringify(queries));
  } catch {
    // A full or blocked store only means this query is not remembered.
  }
}

/** Remembers `query` as the newest entry, dropping an earlier copy of it. */
export function rememberRecent(storage: RecentStorage | undefined, query: string): void {
  const text = query.trim();
  if (text === "") return;
  const kept = readRecent(storage).filter((item) => item.toLowerCase() !== text.toLowerCase());
  write(storage, [text, ...kept].slice(0, RECENT_LIMIT));
}

/** Forgets one remembered query. */
export function forgetRecent(storage: RecentStorage | undefined, query: string): void {
  write(storage, readRecent(storage).filter((item) => item !== query));
}
