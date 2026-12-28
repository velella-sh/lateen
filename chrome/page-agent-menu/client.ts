/*
 * Page agent menu entry: reveals the hidden copy button and loads the shared copy island on first
 * click, so the menu ships no copy code until the reader uses it.
 */

interface CopyButton {
  hidden: boolean;
  dataset: { markdown?: string };
  addEventListener(type: "click", listener: () => void): void;
}
interface CopyStatus {
  textContent: string | null;
  setAttribute?(name: string, value: string): void;
  removeAttribute?(name: string): void;
}
interface Clipboard {
  writeText(text: string): Promise<void>;
}

declare const document: { querySelector(selector: string): unknown };
declare const navigator: { readonly clipboard?: Clipboard | undefined };

if (typeof document !== "undefined") {
  const button = document.querySelector("[data-page-agent-copy]") as CopyButton | null;
  const status = document.querySelector("[data-page-agent-status]") as CopyStatus | null;
  if (button !== null && status !== null && navigator.clipboard !== undefined && button.dataset.markdown) {
    button.hidden = false;
    button.addEventListener("click", () => {
      void import("../copy-markdown/island.ts").then(({ copy, browserFetch }) => {
        void copy(button, { clipboard: navigator.clipboard, fetchText: browserFetch, status });
      }, () => {});
    });
  }
}
