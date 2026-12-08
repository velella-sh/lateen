interface StoryElement {
  dataset: { visitSite?: string; visitBase?: string; visitHead?: string };
  querySelector(selector: string): { hidden: boolean } | null;
}

declare const document: { querySelectorAll(selector: string): Iterable<StoryElement> };
declare const localStorage: { getItem(key: string): string | null; setItem(key: string, value: string): void };

if (typeof document !== "undefined") {
  const previous = new Map<string, string | null>();
  for (const story of document.querySelectorAll("[data-visit-head]")) {
    const { visitSite, visitBase, visitHead } = story.dataset;
    const note = story.querySelector("[data-visit-note]");
    if (visitSite === undefined || visitHead === undefined) continue;
    const key = `lateen:whats-changed:${visitSite}`;
    try {
      if (!previous.has(key)) previous.set(key, localStorage.getItem(key));
      if (note !== null && previous.get(key) === visitBase && visitBase !== visitHead) note.hidden = false;
      localStorage.setItem(key, visitHead);
    } catch {
      // Storage can be blocked. The public report stays readable.
    }
  }
}
