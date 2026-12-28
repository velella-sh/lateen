/*
 * Copy Markdown entry: reveals the hidden button and loads the copy island on first click, so a
 * reader who never copies the page downloads none of the copy code.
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
  const button = document.querySelector("[data-copy-markdown-button]") as CopyButton | null;
  const status = document.querySelector("[data-copy-markdown-status]") as CopyStatus | null;
  if (button !== null && status !== null && navigator.clipboard !== undefined && button.dataset.markdown) {
    button.hidden = false;
    button.addEventListener("click", () => {
      void import("./island.ts").then(({ copy, browserFetch }) => {
        void copy(button, { clipboard: navigator.clipboard, fetchText: browserFetch, status });
      }, () => {});
    });
  }
}
