import { h } from "preact";
import type { ComponentProps } from "@velella/mizzen/contracts";
import { patternOf, t } from "../../i18n/index.ts";
import {
  DERIVED_PREFIX,
  EMPTY_CLASS,
  dataValue,
  fieldValueOf,
  formatField,
  isEmpty,
  kindOf,
  valueState,
  type FieldKind,
} from "../../src/fields.ts";
import { isRecord, parseJson } from "../../src/guards.ts";
import { selectRecords, type SelectedRecord } from "../../src/records.ts";
import { slugOf } from "../chart-data/input.ts";
import table from "../table/index.ts";

/** The Markdown directive this component handles: `::record-table{from="books" columns='[...]'}`. */
export const directive = "record-table";

/** Class on the error a table shows instead of rows. */
export const ERROR_CLASS = "record-table-error";

/** Class on a cell whose column names a field the records do not have. */
export const MISSING_CLASS = "record-table-missing";

/** Class on the wrapper that carries the sort messages; absent when nothing sorts. */
export const SORTABLE_CLASS = "record-table-sortable";

/** Class on a header's sort button. It starts `hidden`; `client.ts` reveals it. */
export const SORT_CLASS = "record-table-sort";

/** Class on the arrow inside a sort button, which shows the direction the column runs. */
export const SORT_INDICATOR_CLASS = "record-table-sort-icon";

/** Class on the live region that announces the new order. */
export const STATUS_CLASS = "record-table-status";

/** Marks the wrapper the island finds with `data-record-table-sort`. */
export const SORT_ATTRIBUTE = "data-record-table-sort";

/** Class on the filter form; it starts `hidden`, and `client.ts` reveals it. */
export const FILTERS_CLASS = "record-table-filters";

/** Class on the note a table shows when no row matches, with the button that clears the filters. */
export const EMPTY_FILTERS_CLASS = "record-table-empty";

/** Class on the button that clears every filter. */
export const CLEAR_FILTERS_CLASS = "record-table-clear";

/** Class on the wrapper a `stack` table uses as its container query; absent otherwise. */
export const STACK_CLASS = "record-table-stack";

/** Class on the column label in each cell of a stacked table; CSS hides it while the row is a row. */
export const LABEL_CLASS = "record-table-label";

/** The kinds whose columns sort in the browser. */
export const SORTABLE_KINDS: readonly FieldKind[] = ["text", "number", "date", "days"];

/** One column of the table, as the page or the directive writes it. */
export interface RecordColumn {
  readonly field: string;
  readonly label?: string;
  readonly kind?: FieldKind;
  /** True to offer a select of the values this column holds; the island hides rows that do not match. */
  readonly filter?: boolean;
}

/** Props from the directive or the page's front matter. */
export type RecordTableProps = {
  /** The collection to read; required unless `records` already holds the rows. */
  from?: string;
  /** Ready rows from `LayoutProps.list.records`; the layout passes them so the table never re-selects. */
  records?: readonly SelectedRecord[];
  /** JSON array of `{ field, label, kind }`, or the array a page's front matter already holds. */
  columns?: string | readonly RecordColumn[];
  /** The table's caption, also its accessible name. */
  caption?: string;
  /** True when the document holds only this page's rows, so sorting them would mislead. */
  paginated?: boolean;
  /** Present (any value, as in `:::record-table{stack}`) to stack rows in a narrow column. */
  stack?: string;
  /** Gives each row an id, this prefix and the record's id, so a chart's bar or a link can land on its row. */
  anchor?: string;
  /** What an empty cell says, "Not measured" on a dashboard; the site's own empty text when absent. */
  missing?: string;
};

/** The id of a row: the directive's prefix and the record's id, reduced to a valid fragment. */
export function rowAnchor(prefix: string, id: string): string | undefined {
  const slug = slugOf(`${prefix}${id}`);
  return prefix === "" || slug === "" ? undefined : slug;
}

/** The columns as written: a JSON string, or the array a page's front matter already holds. */
export function columnsOf(value: unknown): RecordColumn[] {
  const parsed = typeof value === "string" ? parseJson(value) : value;
  if (!Array.isArray(parsed)) return [];
  return parsed.flatMap((entry) => {
    if (!isRecord(entry) || typeof entry.field !== "string" || entry.field.trim() === "") return [];
    return [
      {
        field: entry.field.trim(),
        ...(typeof entry.label === "string" && entry.label.trim() !== "" ? { label: entry.label.trim() } : {}),
        kind: kindOf(entry.kind),
        ...(entry.filter === true ? { filter: true } : {}),
      },
    ];
  });
}


/** True when `record` carries `field`: the id, its own field, or a value the engine derived. */
function knows(record: SelectedRecord, field: string): boolean {
  if (field === "id") return true;
  if (field.startsWith(DERIVED_PREFIX)) {
    return record.derived !== undefined && Object.hasOwn(record.derived, field.slice(DERIVED_PREFIX.length));
  }
  return Object.hasOwn(record.fields, field);
}

/** True when any of the records carries `field`, so a column is missing only when the page cannot answer it. */
function known(field: string, records: readonly SelectedRecord[]): boolean {
  return records.some((record) => knows(record, field));
}

/** The value a column names on one record, the id included; absent when the record has no value. */
function valueOf(record: SelectedRecord, field: string): unknown {
  return field === "id" ? record.id : fieldValueOf(record, field);
}

/**
 * Records of one collection as a table. Every cell goes through `formatField`, and the first column
 * links to the record's page. An unknown collection shows a note instead of a table; an unknown field
 * shows a message inside its cells, so a typo is visible rather than silently empty.
 */
export default function recordTable({ props, page, site }: ComponentProps<Readonly<Record<string, unknown>>>) {
  const input = props as RecordTableProps;
  const from = typeof input.from === "string" ? input.from.trim() : "";
  const lang = page?.lang ?? "en";
  const columns = columnsOf(input.columns);
  const caption = typeof input.caption === "string" ? input.caption.trim() : "";
  const paginated = input.paginated === true;
  const stack = "stack" in input;
  const anchor = typeof input.anchor === "string" ? input.anchor.trim() : "";
  const missing = typeof input.missing === "string" ? input.missing.trim() : "";

  const ready = input.records;
  if ((from === "" && ready === undefined) || columns.length === 0) {
    return h("p", { class: ERROR_CLASS, role: "note" }, t(lang, "record_table_missing_setup"));
  }

  const selection = ready === undefined ? selectRecords(site, page, { collection: from }) : { ok: true as const, records: ready };
  if (!selection.ok) {
    return h("p", { class: ERROR_CLASS, role: "note" }, t(lang, "record_table_unknown_collection", { name: selection.error.name }));
  }

  // Only the columns whose values compare in the browser become a control. It stays `hidden` until
  // `client.ts` reveals it, so a visitor without a script gets no control that would do nothing.
  const sortable = (column: RecordColumn): boolean =>
    !paginated && SORTABLE_KINDS.includes(column.kind ?? "text");

  // Filters read the rows already in the page, so a paginated list has none: they would hide rows the
  // reader cannot bring back. The form stays `hidden` until `client.ts` reveals it.
  const filterable = !paginated && selection.records.length > 0;

  /** The distinct raw values of one column, in the order the rows show them; booleans read as words. */
  const filterValues = (field: string, kind: FieldKind): { value: string; label: string }[] => {
    const seen = new Set<string>();
    const values: { value: string; label: string }[] = [];
    for (const record of selection.records) {
      const value = valueOf(record, field);
      if (!knows(record, field) || isEmpty(value)) continue;
      const raw = String(value);
      if (seen.has(raw)) continue;
      seen.add(raw);
      values.push({
        value: raw,
        label: kind === "boolean" ? t(lang, raw === "true" ? "field_true" : "field_false") : raw,
      });
    }
    return values;
  };

  const controls = filterable
    ? h(
        "form",
        { class: FILTERS_CLASS, role: "search", hidden: true },
        h(
          "label",
          { class: "record-table-filter" },
          h("span", { class: "record-table-filter-label" }, t(lang, "record_table_filter")),
          h("input", { class: "record-table-filter-text", type: "search" }),
        ),
        columns.flatMap((column, index) =>
          column.filter !== true
            ? []
            : [
                h(
                  "label",
                  { class: "record-table-filter" },
                  h(
                    "span",
                    { class: "record-table-filter-label" },
                    t(lang, "record_table_filter_column", { column: column.label ?? column.field }),
                  ),
                  h("select", { class: "record-table-filter-select", "data-column": String(index) }, [
                    h("option", { value: "" }, t(lang, "record_table_filter_all")),
                    ...filterValues(column.field, column.kind ?? "text").map((entry) =>
                      h("option", { value: entry.value }, entry.label),
                    ),
                  ]),
                ),
              ],
        ),
      )
    : null;

  const empty = filterable
    ? h(
        "p",
        { class: EMPTY_FILTERS_CLASS, hidden: true },
        t(lang, "record_table_filter_empty"),
        " ",
        h("button", { class: CLEAR_FILTERS_CLASS, type: "button" }, t(lang, "record_table_filter_clear")),
      )
    : null;

  const head = h(
    "thead",
    null,
    h(
      "tr",
      null,
      columns.map((column) => {
        const label = column.label ?? column.field;
        return h(
          "th",
          {
            scope: "col",
            ...(sortable(column)
              ? {
                  "aria-sort": "none",
                  "data-field": column.field,
                  "data-kind": column.kind ?? "text",
                  "data-label": label,
                }
              : {}),
          },
          label,
          sortable(column)
            ? h(
                "button",
                {
                  class: SORT_CLASS,
                  type: "button",
                  hidden: true,
                  "aria-label": t(lang, "record_table_sort", { column: label }),
                },
                h("span", { class: SORT_INDICATOR_CLASS, "aria-hidden": "true" }, "↕"),
              )
            : null,
        );
      }),
    ),
  );

  const body = h(
    "tbody",
    null,
    selection.records.map((record) =>
      h(
        "tr",
        { id: rowAnchor(anchor, record.id) },
        columns.map((column, index) => {
          const has = known(column.field, selection.records);
          const value = valueOf(record, column.field);
          const cell = has && missing !== "" && valueState(value) === "missing"
            ? h("span", { class: EMPTY_CLASS, "data-state": "missing" }, missing)
            : has
            ? dataValue(column.field, value, column.kind, formatField(value, column.kind, lang, site?.config) as never)
            : h("span", { class: MISSING_CLASS }, t(lang, "record_table_unknown_field", { name: column.field }));
          // A reference cell links to the record the engine resolved; the row's own page wins in the first column.
          const href = record.links?.[column.field];
          const reference = has && href !== undefined && href !== "" ? h("a", { href }, cell as never) : cell;
          const content =
            index === 0 && record.url !== undefined ? h("a", { href: record.url }, cell as never) : reference;
          const state = has ? valueState(value) : undefined;
          return h(
            "td",
            {
              class: "record-table-cell",
              "data-kind": column.kind ?? "text",
              ...(state === undefined ? {} : { "data-state": state }),
              ...(has && !isEmpty(value) ? { "data-value": String(value) } : {}),
            },
            // The separator keeps the label from running into the value where no stylesheet hides it.
            stack ? h("span", { class: LABEL_CLASS }, `${column.label ?? column.field}: `) : null,
            content as never,
          );
        }),
      ),
    ),
  );

  const rendered = h(
    table,
    (caption === "" ? {} : { label: caption }) as never,
    [caption === "" ? null : h("caption", null, caption), head, body] as never,
  );
  // The wrapper is the container the stacked form queries, so a table narrows inside a page column
  // without a viewport media query. A table that does not opt in keeps its scroll region as is.
  const stacked = stack ? h("div", { class: STACK_CLASS }, rendered) : rendered;
  const wrapped = filterable || columns.some(sortable);
  if (!wrapped) return stacked;

  // The island reads every word it announces from here, as the search dialog does.
  return h(
    "div",
    {
      class: SORTABLE_CLASS,
      [SORT_ATTRIBUTE]: true,
      "data-sort-ascending": patternOf(lang, "record_table_sorted_ascending"),
      "data-sort-descending": patternOf(lang, "record_table_sorted_descending"),
      "data-filter-count": patternOf(lang, "record_table_filter_count"),
    },
    h("p", { class: STATUS_CLASS, role: "status" }),
    controls,
    stacked,
    empty,
  );
}
