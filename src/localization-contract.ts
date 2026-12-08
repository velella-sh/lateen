import { readFile } from "node:fs/promises";
import type { ReadinessStatus } from "@velella/mizzen/contracts";
import { isRecord } from "./guards.ts";
import { validate as validateJsonSchema, type JsonSchema } from "./report-schema.ts";

export type LocalizationContractStatus = ReadinessStatus;
export type LocalizationDirection = "ltr" | "rtl";
export type LocalizationPlural = "zero" | "one" | "two" | "few" | "many" | "other";

export interface LocalizationContractRule {
  readonly id: string;
  readonly title: string;
  readonly method: string;
}

export const LOCALIZATION_CONTRACT_RULES: readonly LocalizationContractRule[] = [
  { id: "LC-001", title: "Supported valid locales", method: "Parse Intl.Locale values and require exactly one English, Persian and Arabic catalog." },
  { id: "LC-010", title: "Complete message catalogs", method: "Validate the official i18n schema and compare keys, placeholders and resolved messages without fallback." },
  { id: "LC-020", title: "CLDR plural selection", method: "Compare expected plural categories with Intl.PluralRules for each locale and count." },
  { id: "LC-021", title: "Locale numerals", method: "Format counted values with Intl.NumberFormat and explicit language numbering systems." },
  { id: "LC-030", title: "Language and direction", method: "Compare output direction with the primary content language." },
  { id: "LC-040", title: "Exact translation and author interpolation", method: "Render plain-text placeholders and compare the complete isolated result." },
  { id: "LC-041", title: "Explicit untranslated-content fallback", method: "Compare requested and content locales, direction, fallback provenance and unchanged source text." },
  { id: "LC-050", title: "Plain text and safe reports", method: "Scan message values for HTML and render escaped plain Markdown without page assets." },
];

export interface LocalizationCatalog {
  readonly locale: string;
  readonly messages: Readonly<Record<string, string>>;
}

export interface LocalizationCase {
  readonly name: string;
  readonly locale: string;
  readonly key: string;
  readonly count?: number;
  readonly values?: Readonly<Record<string, string | number>>;
  readonly expected: {
    readonly text: string;
    readonly plural?: LocalizationPlural;
    readonly direction: LocalizationDirection;
  };
}

export interface LocalizationAuthorString {
  readonly name: string;
  readonly requestedLocale: string;
  readonly contentLocale: string;
  readonly sourceText: string;
  readonly text: string;
  readonly direction: LocalizationDirection;
  readonly fallback: boolean;
}

export interface LocalizationContractInput {
  readonly catalogs: readonly LocalizationCatalog[];
  readonly cases: readonly LocalizationCase[];
  readonly authorStrings?: readonly LocalizationAuthorString[];
}

export interface LocalizationContractCheck {
  readonly rule: string;
  readonly subject: string;
  readonly status: LocalizationContractStatus;
  readonly message: string;
}

export interface LocalizationContractReport {
  readonly reportVersion: 1;
  readonly profile: "localization-contract/v1";
  readonly tool: "@velella/lateen/conformance";
  readonly status: LocalizationContractStatus;
  readonly summary: { readonly pass: number; readonly fail: number; readonly unknown: number };
  readonly rules: readonly LocalizationContractRule[];
  readonly checks: readonly LocalizationContractCheck[];
}

const PLURALS = new Set(["zero", "one", "two", "few", "many", "other"]);
const LANGUAGES = new Set(["en", "fa", "ar"]);
const NUMBERING_SYSTEMS = new Set(Intl.supportedValuesOf("numberingSystem"));
const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;

function localeOf(value: unknown, subject: string): Intl.Locale {
  if (typeof value !== "string" || value.trim() === "") throw new Error(`localization contract needs a valid supported locale for ${subject}`);
  let locale: Intl.Locale;
  try {
    locale = new Intl.Locale(value);
  } catch {
    throw new Error(`localization contract needs a valid supported locale for ${subject}`);
  }
  if (!LANGUAGES.has(locale.language)) throw new Error(`localization contract needs a supported locale for ${subject}: en, fa or ar`);
  return locale;
}

function directionOf(locale: Intl.Locale): LocalizationDirection {
  return locale.language === "en" ? "ltr" : "rtl";
}

function validateInput(input: LocalizationContractInput): void {
  if (!isRecord(input) || !Array.isArray(input.catalogs) || input.catalogs.length !== 3) {
    throw new Error("localization contract needs exactly one en, fa and ar catalog");
  }
  if (!Array.isArray(input.cases) || input.cases.length === 0) throw new Error("localization contract needs at least one case");
  const languages = new Set<string>();
  for (const [index, catalog] of input.catalogs.entries()) {
    if (!isRecord(catalog)) throw new Error(`localization contract catalog ${index} must be an object`);
    const locale = localeOf(catalog.locale, `catalog ${index}`);
    if (languages.has(locale.language)) throw new Error("localization contract needs exactly one en, fa and ar catalog");
    languages.add(locale.language);
  }
  if (languages.size !== 3) throw new Error("localization contract needs exactly one en, fa and ar catalog");

  const names = new Set<string>();
  for (const [index, item] of input.cases.entries()) {
    if (!isRecord(item)) throw new Error(`localization contract case ${index} must be an object`);
    if (typeof item.name !== "string" || item.name.trim() === "") throw new Error(`localization contract case ${index} needs a non-empty name`);
    if (names.has(item.name)) throw new Error("localization contract needs unique case names");
    names.add(item.name);
    localeOf(item.locale, `case ${item.name}`);
    if (typeof item.key !== "string" || item.key.trim() === "") throw new Error(`localization contract case ${item.name} needs a non-empty key`);
    if (item.count !== undefined && (typeof item.count !== "number" || !Number.isInteger(item.count) || item.count < 0)) {
      throw new Error(`localization contract case ${item.name} count must be a non-negative integer`);
    }
    if (item.values !== undefined && (!isRecord(item.values) || Object.values(item.values).some((value) => typeof value !== "string" && (typeof value !== "number" || !Number.isFinite(value))))) {
      throw new Error(`localization contract case ${item.name} values must contain only strings and finite numbers`);
    }
    if (!isRecord(item.expected) || typeof item.expected.text !== "string" || !["ltr", "rtl"].includes(item.expected.direction as string)) {
      throw new Error(`localization contract case ${item.name} needs expected text and direction`);
    }
    if (item.count !== undefined && (typeof item.expected.plural !== "string" || !PLURALS.has(item.expected.plural))) {
      throw new Error(`localization contract case ${item.name} needs a valid expected plural`);
    }
    if (item.expected.plural !== undefined && (typeof item.expected.plural !== "string" || !PLURALS.has(item.expected.plural))) {
      throw new Error(`localization contract case ${item.name} has an invalid expected plural`);
    }
  }

  if (input.authorStrings !== undefined && !Array.isArray(input.authorStrings)) throw new Error("localization contract authorStrings must be an array");
  for (const [index, item] of (input.authorStrings ?? []).entries()) {
    if (!isRecord(item)) throw new Error(`localization contract author string ${index} must be an object`);
    if (typeof item.name !== "string" || item.name.trim() === "") throw new Error(`localization contract author string ${index} needs a non-empty name`);
    if (names.has(item.name)) throw new Error("localization contract needs unique case names");
    names.add(item.name);
    localeOf(item.requestedLocale, `author string ${item.name} requestedLocale`);
    localeOf(item.contentLocale, `author string ${item.name} contentLocale`);
    if (typeof item.sourceText !== "string" || typeof item.text !== "string" || !["ltr", "rtl"].includes(item.direction as string) || typeof item.fallback !== "boolean") {
      throw new Error(`localization contract author string ${item.name} has invalid text, direction or fallback`);
    }
  }
}

function check(rule: string, subject: string, status: LocalizationContractStatus, message: string): LocalizationContractCheck {
  return { rule, subject, status, message };
}

function outcome(rule: string, subject: string, ok: boolean, pass: string, fail: string): LocalizationContractCheck {
  return check(rule, subject, ok ? "pass" : "fail", ok ? pass : fail);
}

function placeholders(text: string): string[] {
  return [...new Set([...text.matchAll(/\{(\w+)\}/g)].flatMap((match) => match[1] === undefined ? [] : [match[1]]))].sort();
}

function formatNumber(locale: Intl.Locale, count: number): string {
  const preferred = locale.numberingSystem;
  const numberingSystem = preferred !== undefined && NUMBERING_SYSTEMS.has(preferred)
    ? preferred
    : locale.language === "fa" ? "arabext" : locale.language === "ar" ? "arab" : "latn";
  return new Intl.NumberFormat(locale.baseName, { numberingSystem }).format(count);
}

function textDirection(text: string): LocalizationDirection | undefined {
  const letter = /\p{L}/u.exec(text)?.[0];
  if (letter === undefined) return undefined;
  return RTL.test(letter) ? "rtl" : "ltr";
}

function isolated(value: string, direction: LocalizationDirection | undefined): string {
  const own = textDirection(value);
  return own === undefined || direction === undefined || own === direction ? value : `\u2068${value}\u2069`;
}

function overall(checks: readonly LocalizationContractCheck[]): LocalizationContractStatus {
  if (checks.some((item) => item.status === "fail")) return "fail";
  if (checks.some((item) => item.status === "unknown")) return "unknown";
  return "pass";
}

function markdownText(value: string): string {
  return value.replace(/[\\!"#$%&'()*+,\-./:;<=>?@\[\\\]^_`{|}~]/g, "\\$&").replace(/\r\n?|\n/g, " ");
}

/** Checks localization-contract/v1 against independent English, Persian and Arabic catalogs. */
export async function runLocalizationContract(input: LocalizationContractInput): Promise<LocalizationContractReport> {
  validateInput(input);
  const schema = await readFile(new URL("../schema/i18n.schema.json", import.meta.url), "utf8")
    .then((text) => JSON.parse(text) as JsonSchema)
    .catch(() => undefined);
  const catalogs = new Map(input.catalogs.map((catalog) => [new Intl.Locale(catalog.locale).language, catalog]));
  const english = catalogs.get("en") as LocalizationCatalog;
  const checks: LocalizationContractCheck[] = [];

  for (const catalog of input.catalogs) {
    const locale = new Intl.Locale(catalog.locale);
    const language = locale.language;
    checks.push(outcome("LC-001", language, true, `The ${language} catalog has a valid supported locale.`, ""));
    if (schema === undefined) {
      checks.push(check("LC-010", language, "unknown", "The official i18n schema could not be read; catalog completeness was not measured."));
    } else {
      const problems = validateJsonSchema(schema, catalog.messages);
      const messages = isRecord(catalog.messages) ? catalog.messages : {};
      if (language !== "en") {
        const source = isRecord(english.messages) ? english.messages : {};
        const missing = Object.keys(source).filter((key) => !(key in messages));
        const extra = Object.keys(messages).filter((key) => !(key in source));
        if (missing.length > 0) problems.push(`missing keys: ${missing.join(", ")}`);
        if (extra.length > 0) problems.push(`extra keys: ${extra.join(", ")}`);
        for (const key of Object.keys(source).filter((name) => name in messages)) {
          const sourceText = typeof source[key] === "string" ? source[key] : "";
          const translatedText = typeof messages[key] === "string" ? messages[key] : "";
          if (placeholders(sourceText).join(",") !== placeholders(translatedText).join(",")) problems.push(`${key} changes the English placeholder set`);
        }
      }
      for (const [key, value] of Object.entries(messages)) {
        if (typeof value === "string" && /[{}]/.test(value.replace(/\{\w+\}/g, ""))) problems.push(`${key} has a malformed placeholder`);
      }
      checks.push(outcome(
        "LC-010",
        language,
        problems.length === 0,
        `The ${language} catalog satisfies the official schema and English key and placeholder contract.`,
        `The ${language} catalog is incomplete: ${problems.join("; ")}.`,
      ));
    }
    const values = isRecord(catalog.messages) ? Object.values(catalog.messages) : [];
    const plain = values.every((value) => typeof value === "string" && !/[<>]/.test(value));
    checks.push(outcome("LC-050", language, plain, `The ${language} catalog contains plain text only.`, `The ${language} catalog contains HTML angle brackets or a non-string message.`));
  }

  for (const item of input.cases) {
    const locale = new Intl.Locale(item.locale);
    const catalog = catalogs.get(locale.language) as LocalizationCatalog;
    const category = item.count === undefined ? undefined : new Intl.PluralRules(item.locale).select(item.count);
    const messageKey = category === undefined ? item.key : `${item.key}_${category}`;
    const template = isRecord(catalog.messages) && typeof catalog.messages[messageKey] === "string" ? catalog.messages[messageKey] : undefined;
    const direction = directionOf(locale);
    const formatted = item.count === undefined ? undefined : formatNumber(locale, item.count);
    const values: Record<string, string | number> = { ...item.values, ...(formatted === undefined ? {} : { n: formatted }) };
    let unresolved = false;
    const rendered = template?.replace(/\{(\w+)\}/g, (placeholder, name: string) => {
      const value = values[name];
      if (value === undefined) {
        unresolved = true;
        return placeholder;
      }
      return isolated(String(value), textDirection(template));
    });

    checks.push(outcome(
      "LC-010",
      item.name,
      template !== undefined,
      `${messageKey} exists in the ${locale.language} catalog.`,
      `${messageKey} is missing from the ${locale.language} catalog; no fallback was used.`,
    ));
    if (category !== undefined) {
      checks.push(outcome(
        "LC-020",
        item.name,
        item.expected.plural === category,
        `${item.name} selects the ${category} plural category.`,
        `${item.name} expects ${String(item.expected.plural)} but CLDR selects ${category}.`,
      ));
      if (template === undefined || formatted === undefined) {
        checks.push(check("LC-021", item.name, "unknown", "The count could not be measured because its message is missing."));
      } else {
        const needed = template.includes("{n}");
        const matches = !needed || item.expected.text.includes(formatted);
        checks.push(outcome(
          "LC-021",
          item.name,
          matches,
          needed ? "The expected output contains the locale-formatted count." : "The selected message has no numeric placeholder.",
          "The expected output does not contain the locale-formatted count.",
        ));
      }
    }
    checks.push(outcome(
      "LC-030",
      item.name,
      item.expected.direction === direction,
      `${item.name} follows the ${direction} direction of ${locale.language}.`,
      `${item.name} must use ${direction} for ${locale.language}.`,
    ));
    checks.push(outcome(
      "LC-040",
      item.name,
      rendered !== undefined && !unresolved && rendered === item.expected.text,
      `${item.name} matches the exact translated and interpolated output.`,
      template === undefined
        ? `${item.name} cannot render the missing ${messageKey}; no key or English fallback was used.`
        : `${item.name} differs from the expected translation or has an unresolved placeholder.`,
    ));
  }

  for (const item of input.authorStrings ?? []) {
    const requested = new Intl.Locale(item.requestedLocale);
    const content = new Intl.Locale(item.contentLocale);
    const fallback = requested.language !== content.language;
    const direction = directionOf(content);
    const ok = item.fallback === fallback && item.direction === direction && (!fallback || item.text === item.sourceText);
    checks.push(outcome(
      "LC-041",
      item.name,
      ok,
      fallback ? "Untranslated author text keeps its source, explicit fallback and content direction." : "Translated author text names its actual language and direction.",
      "Author content must mark locale fallback, preserve fallback text and follow the actual content direction.",
    ));
  }

  return {
    reportVersion: 1,
    profile: "localization-contract/v1",
    tool: "@velella/lateen/conformance",
    status: overall(checks),
    summary: {
      pass: checks.filter((item) => item.status === "pass").length,
      fail: checks.filter((item) => item.status === "fail").length,
      unknown: checks.filter((item) => item.status === "unknown").length,
    },
    rules: LOCALIZATION_CONTRACT_RULES,
    checks,
  };
}

/** Renders a localization report as escaped plain Markdown without embedding message source text. */
export function localizationContractMarkdown(report: LocalizationContractReport): string {
  if (report.reportVersion !== 1 || report.profile !== "localization-contract/v1" || report.tool !== "@velella/lateen/conformance") {
    throw new Error("unsupported localization contract report contract");
  }
  const lines = [
    "# Localization contract localization-contract/v1",
    "",
    `Status: **${report.status}** — ${report.summary.pass} passed, ${report.summary.fail} failed, ${report.summary.unknown} unknown.`,
    "",
    "| Subject | Rule | Status | Message |",
    "| --- | --- | --- | --- |",
  ];
  for (const item of report.checks) lines.push(`| ${markdownText(item.subject)} | ${item.rule} | ${item.status} | ${markdownText(item.message)} |`);
  return `${lines.join("\n")}\n`;
}
