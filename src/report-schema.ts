/**
 * A small JSON Schema reader for the checked-in report schemas. It covers the keywords those schemas
 * use and nothing else: `type`, `required`, `properties`, `propertyNames`, `additionalProperties`,
 * `items`, `enum`, `const`, local `$ref`/`$defs`, string, object and array bounds, `minimum`, and
 * `pattern`. A schema keyword outside this set is a failure
 * rather than a check that silently passes, so a schema cannot promise more than this reader proves.
 */
export type JsonSchema = {
  readonly type?: string | readonly string[];
  readonly required?: readonly string[];
  readonly properties?: Readonly<Record<string, JsonSchema>>;
  readonly propertyNames?: JsonSchema;
  readonly additionalProperties?: boolean | JsonSchema;
  readonly items?: JsonSchema;
  readonly enum?: readonly unknown[];
  readonly const?: unknown;
  readonly $ref?: string;
  readonly $defs?: Readonly<Record<string, JsonSchema>>;
  readonly minLength?: number;
  readonly maxLength?: number;
  readonly minimum?: number;
  readonly minItems?: number;
  readonly maxItems?: number;
  readonly minProperties?: number;
  readonly pattern?: string;
};

const KEYWORDS = new Set([
  "$schema",
  "$id",
  "$comment",
  "title",
  "description",
  "type",
  "required",
  "properties",
  "propertyNames",
  "additionalProperties",
  "items",
  "enum",
  "const",
  "$ref",
  "$defs",
  "minLength",
  "maxLength",
  "minimum",
  "minItems",
  "maxItems",
  "minProperties",
  "pattern",
]);

type Kind = "object" | "array" | "string" | "number" | "integer" | "boolean" | "null";

function kindOf(value: unknown): Kind {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (typeof value === "number") return Number.isInteger(value) ? "integer" : "number";
  if (typeof value === "object") return "object";
  if (typeof value === "string") return "string";
  if (typeof value === "boolean") return "boolean";
  return "null";
}

function matchesType(value: unknown, type: string): boolean {
  const kind = kindOf(value);
  if (type === "number") return kind === "number" || kind === "integer";
  return kind === type;
}

function label(path: string): string {
  return path === "" ? "the report" : path;
}

/** Every reason `value` does not satisfy `schema`, as readable sentences; empty when it does. */
export function validate(schema: JsonSchema, value: unknown, path = "", root: JsonSchema = schema): string[] {
  const errors: string[] = [];
  const where = label(path);
  if (schema.$ref !== undefined) {
    const match = /^#\/\$defs\/([^/]+)$/.exec(schema.$ref);
    const target = match === null ? undefined : root.$defs?.[match[1] as string];
    if (target === undefined) errors.push(`${where}: the schema uses the unknown reference ${schema.$ref}`);
    else errors.push(...validate(target, value, path, root));
  }
  for (const keyword of Object.keys(schema)) {
    if (!KEYWORDS.has(keyword)) errors.push(`${where}: the schema uses the unsupported keyword ${JSON.stringify(keyword)}`);
  }

  const types = schema.type === undefined ? [] : typeof schema.type === "string" ? [schema.type] : schema.type;
  if (types.length > 0 && !types.some((type) => matchesType(value, type))) {
    errors.push(`${where}: expected ${types.join(" or ")}, got ${kindOf(value)}`);
    return errors;
  }

  if (schema.enum !== undefined && !schema.enum.some((option) => JSON.stringify(option) === JSON.stringify(value))) {
    errors.push(`${where}: ${JSON.stringify(value)} is not one of ${JSON.stringify(schema.enum)}`);
  }
  if (schema.const !== undefined && JSON.stringify(schema.const) !== JSON.stringify(value)) {
    errors.push(`${where}: ${JSON.stringify(value)} is not ${JSON.stringify(schema.const)}`);
  }
  if (typeof value === "number" && schema.minimum !== undefined && value < schema.minimum) {
    errors.push(`${where}: ${value} is below the minimum ${schema.minimum}`);
  }
  if (typeof value === "string" && schema.minLength !== undefined && value.length < schema.minLength) {
    errors.push(`${where}: length ${value.length} is below the minimum length ${schema.minLength}`);
  }
  if (typeof value === "string" && schema.maxLength !== undefined && value.length > schema.maxLength) {
    errors.push(`${where}: length ${value.length} is above the maximum length ${schema.maxLength}`);
  }
  if (typeof value === "string" && schema.pattern !== undefined && !new RegExp(schema.pattern).test(value)) {
    errors.push(`${where}: ${JSON.stringify(value)} does not match ${schema.pattern}`);
  }

  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      errors.push(`${where}: ${value.length} items, wants at least ${schema.minItems}`);
    }
    if (schema.maxItems !== undefined && value.length > schema.maxItems) {
      errors.push(`${where}: ${value.length} items, wants at most ${schema.maxItems}`);
    }
    if (schema.items !== undefined) {
      value.forEach((item, index) => errors.push(...validate(schema.items as JsonSchema, item, `${path}[${index}]`, root)));
    }
  }

  if (kindOf(value) === "object") {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record);
    if (schema.minProperties !== undefined && keys.length < schema.minProperties) {
      errors.push(`${where}: ${keys.length} properties, wants at least ${schema.minProperties}`);
    }
    for (const key of schema.required ?? []) {
      if (!Object.prototype.hasOwnProperty.call(record, key)) errors.push(`${where}: ${key} is missing`);
    }
    for (const [key, child] of Object.entries(schema.properties ?? {})) {
      if (Object.prototype.hasOwnProperty.call(record, key)) {
        errors.push(...validate(child, record[key], path === "" ? key : `${path}.${key}`, root));
      }
    }
    const allowed = new Set(Object.keys(schema.properties ?? {}));
    for (const key of keys) {
      if (schema.propertyNames !== undefined) {
        errors.push(...validate(schema.propertyNames, key, path === "" ? key : `${path}.${key}`, root));
      }
      if (allowed.has(key)) continue;
      if (schema.additionalProperties === false) {
        errors.push(`${where}: ${key} is not a documented field`);
      } else if (typeof schema.additionalProperties === "object") {
        errors.push(...validate(schema.additionalProperties, record[key], path === "" ? key : `${path}.${key}`, root));
      }
    }
  }

  return errors;
}
