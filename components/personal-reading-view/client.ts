/// <reference lib="dom" />
import { writeClipboard } from "../../chrome/clipboard/result.ts";
import { defaultReadingSettings, parseReadingFragment, readingFields, readingFragment } from "./model.ts";
import type { ReadingSettings } from "./model.ts";

const roots = [...document.querySelectorAll<HTMLElement>("[data-reading-view]")];

function activate(): void {
  const first = roots[0];
  if (!first) return;
  const storageKey = `lateen:personal-reading-view:${first.dataset.readingBase ?? ""}`;
  let local: ReadingSettings = { ...defaultReadingSettings };
  try {
    local = parseReadingFragment(localStorage.getItem(storageKey) ?? "") ?? local;
  } catch {
    // Browser privacy settings can disable storage; the controls still work in this tab.
  }

  const views = roots.flatMap((root) => {
    const controls = root.querySelector<HTMLDetailsElement>(".reading-view-settings");
    const sample = root.querySelector<HTMLElement>(".reading-view-sample");
    const copy = controls?.querySelector<HTMLButtonElement>("[data-reading-copy]");
    const reset = controls?.querySelector<HTMLButtonElement>("[data-reading-clear]");
    const status = controls?.querySelector<HTMLElement>("[role=status]");
    const link = controls?.querySelector<HTMLInputElement>(".reading-view-link input");
    const fields = [...(controls?.querySelectorAll<HTMLSelectElement>("select") ?? [])];
    if (!controls || !sample || !copy || !reset || !status || !link || !link.labels?.[0]) return [];
    return [{ root, controls, sample, copy, reset, status, link, label: link.labels[0], fields }];
  });

  let settings = local;
  let copyVersion = 0;
  function render(notice?: "readingInvalid" | "readingReset"): void {
    copyVersion++;
    for (const { root, sample, status, fields, label } of views) {
      root.dataset.motion = settings.motion;
      for (const key of readingFields) sample.dataset[key] = settings[key];
      for (const field of fields) {
        const key = readingFields.find((key) => key === field.name);
        if (key) field.value = settings[key];
      }
      status.textContent = notice ? root.dataset[notice] ?? "" : "";
      label.hidden = true;
    }
  }

  function restore(): void {
    const shared = parseReadingFragment(location.hash);
    settings = shared ?? local;
    render(shared === null ? "readingInvalid" : undefined);
  }

  function save(next: ReadingSettings, notice?: "readingReset"): void {
    local = settings = next;
    try {
      localStorage.setItem(storageKey, readingFragment(next));
    } catch {
      // Keep the in-memory setting available if writes are blocked.
    }
    if (parseReadingFragment(location.hash) !== undefined) {
      const url = new URL(location.href);
      url.hash = "";
      history.replaceState(history.state, "", url);
    }
    render(notice);
  }

  restore();
  window.addEventListener("hashchange", restore);
  for (const { root, controls, copy, reset, status, link, label, fields } of views) {
    controls.hidden = false;
    for (const field of fields) field.addEventListener("change", () => {
      save({ ...settings, [field.name]: field.value });
    });
    reset.addEventListener("click", () => save({ ...defaultReadingSettings }, "readingReset"));
    copy.addEventListener("click", async () => {
      const version = ++copyVersion;
      const url = new URL(location.href);
      url.hash = readingFragment(settings);
      const copied = await writeClipboard(navigator.clipboard, url.href);
      if (version !== copyVersion) return;
      status.textContent = copied ? root.dataset.readingCopied ?? "" : "";
      label.hidden = copied;
      if (!copied) {
        link.value = url.href;
        link.select();
      }
    });
  }
}

activate();
