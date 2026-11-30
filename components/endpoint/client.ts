/* endpoint island: reveals the copy button on the request line and wires it with the code copy control from the terminal island. Without a clipboard the button stays hidden. */
import { activate, type Clipboard, type CopyButton, type CopyEnv } from "../terminal/client.ts";

/** Selector for the button (`COPY_ATTRIBUTE` in `index.ts`). */
export const BUTTON_SELECTOR = "[data-endpoint-copy]";

/** The part of the document the island uses. */
export interface EndpointDocument {
  querySelectorAll(selector: string): Iterable<CopyButton>;
}

/** Wires every endpoint copy button on the page. The button copies its `data-commands` value. */
export function activateAll(doc: EndpointDocument, env: CopyEnv): void {
  for (const button of doc.querySelectorAll(BUTTON_SELECTOR)) activate(button, env);
}

const globals = globalThis as unknown as {
  document?: EndpointDocument;
  navigator?: { clipboard?: Clipboard };
  setTimeout(callback: () => void, ms: number): unknown;
};

// The island runs when the browser loads it; nothing happens in a runtime without a document.
if (globals.document) {
  activateAll(globals.document, {
    clipboard: globals.navigator?.clipboard,
    schedule: (callback, ms) => globals.setTimeout(callback, ms),
  });
}
