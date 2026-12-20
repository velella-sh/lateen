function enhance(report: Element): void {
  const filters = report.querySelector<HTMLElement>(".migration-report-filters");
  const source = filters?.querySelector<HTMLSelectElement>("[data-filter=source]");
  const status = filters?.querySelector<HTMLSelectElement>("[data-filter=status]");
  const count = report.querySelector<HTMLElement>(".migration-report-count");
  const template = count?.dataset.resultTemplate;
  if (!filters || !source || !status || !count || !template) return;
  const entries = [...report.querySelectorAll<HTMLElement>(".migration-report-list > li")];
  const numbers = new Intl.NumberFormat(count.lang || "en");

  const update = (): void => {
    let shown = 0;
    for (const entry of entries) {
      const filtered = (source.value !== "" && source.value !== entry.dataset.source) ||
        (status.value !== "" && status.value !== entry.dataset.status);
      entry.toggleAttribute("data-filtered", filtered);
      if (!filtered) shown++;
    }
    count.textContent = shown === 0 ? count.dataset.empty ?? "" : template.replace("{count}", numbers.format(shown));
  };

  filters.addEventListener("change", update);
  update();
  filters.hidden = false;
}

if (typeof document !== "undefined") document.querySelectorAll(".migration-report-page").forEach(enhance);
