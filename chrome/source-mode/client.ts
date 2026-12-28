/*
 * Source mode entry: reveals the switch and loads the mode code on the first use, or on load for a
 * `?source=` jump, so pages where the reader never opens source mode download none of it.
 */

/** A control inside the switch root. */
export interface SourceControl {
  addEventListener(type: "click", listener: (event: ClickEvent) => void): void;
  removeEventListener(type: "click", listener: (event: ClickEvent) => void): void;
  click(): void;
}

export interface ClickEvent {
  preventDefault(): void;
}

/** The switch root as the entry reads it. */
export interface SourceRoot {
  hidden: boolean;
  querySelector(selector: string): unknown;
}

/** Everything the entry reads; tests pass fakes, the browser the globals. */
export interface LazySourceEnv {
  readonly search: string;
  /** Loads the mode and stamps the labels; called once per attempt, retried after a failure. */
  load(): Promise<unknown>;
}

/** Reveals the switch and wires its controls to load the mode on first use. */
export function armSourceMode(root: SourceRoot, env: LazySourceEnv): void {
  root.hidden = false;
  const jump = new URLSearchParams(env.search).has("source");
  const controls = [".source-mode-button", ".source-folder-button", ".source-exit-button"]
    .map((selector) => root.querySelector(selector) as SourceControl | null)
    .filter((control): control is SourceControl => control !== null);
  let loading: Promise<unknown> | undefined;
  let opened = false;
  const ensureLoaded = (): Promise<unknown> => {
    if (loading === undefined) {
      loading = env.load().catch((error: unknown) => {
        loading = undefined;
        throw error;
      });
    }
    return loading;
  };
  const record = controls.map((control) => {
    const onClick = (event: ClickEvent): void => {
      if (opened) return;
      event.preventDefault();
      void ensureLoaded().then(
        () => {
          if (opened) return;
          opened = true;
          detach();
          // On a ?source= jump the boot owns the mode state; only retry the load, never replay a toggle.
          if (!jump) control.click();
        },
        () => {},
      );
    };
    control.addEventListener("click", onClick);
    return { control, onClick };
  });
  const detach = (): void => {
    for (const { control, onClick } of record) control.removeEventListener("click", onClick);
  };
  if (jump) {
    void ensureLoaded().then(
      () => detach(),
      () => {},
    );
  }
}

interface BrowserDocument {
  querySelector(selector: string): unknown;
}
declare const document: BrowserDocument;
declare const location: { readonly search: string };

if (typeof document !== "undefined") {
  const root = document.querySelector("[data-source-mode]") as SourceRoot | null;
  if (root !== null) {
    armSourceMode(root, { search: location.search, load: () => import("./boot.ts") });
  }
}
