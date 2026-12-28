/*
 * Shared browser wiring for the two copy-page entries: reveals the hidden copy button when the
 * clipboard exists, then loads the copy island on first click.
 */

import type { CopyButton, CopyStatus, Clipboard } from "./island.ts";

type CopyIsland = typeof import("./island.ts");

/** The browser globals the wiring reads; tests pass fakes. */
export interface CopyEntryGlobals {
  readonly document?: { querySelector(selector: string): unknown } | undefined;
  readonly navigator?: { readonly clipboard?: Clipboard | undefined } | undefined;
  readonly fetch?: unknown;
}

/** Wires one copy button and status region to the lazily loaded shared island. */
export function wireCopyButton(
  buttonSelector: string,
  statusSelector: string,
  load: () => Promise<CopyIsland>,
  globals: CopyEntryGlobals = globalThis as unknown as CopyEntryGlobals,
): void {
  const document = globals.document;
  if (document === undefined) return;
  const button = document.querySelector(buttonSelector) as CopyButton | null;
  const status = document.querySelector(statusSelector) as CopyStatus | null;
  if (
    button === null ||
    status === null ||
    globals.navigator?.clipboard === undefined ||
    typeof globals.fetch !== "function" ||
    !button.dataset.markdown
  ) {
    return;
  }
  button.hidden = false;
  button.addEventListener("click", () => {
    void load().then(
      ({ copy, browserFetch }) => {
        void copy(button, { clipboard: globals.navigator?.clipboard, fetchText: browserFetch, status });
      },
      () => {
        if (button.dataset.copyFailed !== undefined) status.textContent = button.dataset.copyFailed;
      },
    );
  });
}
