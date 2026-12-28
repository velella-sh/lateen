import type { Site } from "@velella/mizzen/contracts";
import { isRecord } from "./guards.ts";

type Fields = Readonly<Record<string, unknown>>;

interface PolicyContext {
  /** Policy paths plus `id`, parsed once; `undefined` when every field is public. */
  readonly paths: readonly (readonly string[])[] | undefined;
  readonly fieldSegments: Map<string, readonly string[]>;
  readonly publicFields: Map<string, boolean>;
  readonly projections: WeakMap<Fields, Fields>;
}

const contexts = new WeakMap<Site, Map<string, PolicyContext>>();

function segments(path: string): string[] {
  return path.split(".").map((key) => key.trim()).filter(Boolean);
}

function policyOf(site: Site | undefined, collection: string): readonly string[] | undefined {
  return site?.config?.collections?.[collection]?.public;
}

function contextOf(site: Site | undefined, collection: string): PolicyContext | undefined {
  if (site === undefined) return undefined;
  let byCollection = contexts.get(site);
  if (byCollection === undefined) {
    byCollection = new Map();
    contexts.set(site, byCollection);
  }
  const cached = byCollection.get(collection);
  if (cached !== undefined) return cached;
  const policy = policyOf(site, collection);
  const context: PolicyContext = {
    paths: policy === undefined ? undefined : [["id"], ...policy.map(segments)],
    fieldSegments: new Map(),
    publicFields: new Map(),
    projections: new WeakMap(),
  };
  byCollection.set(collection, context);
  return context;
}

/** Whether a field's entire value can be published, including by alternate sources such as normalized dates. */
export function isPublicField(site: Site | undefined, collection: string, field: string): boolean {
  const context = contextOf(site, collection);
  if (context?.paths === undefined) return true;
  const cached = context.publicFields.get(field);
  if (cached !== undefined) return cached;
  let path = context.fieldSegments.get(field);
  if (path === undefined) {
    path = segments(field);
    context.fieldSegments.set(field, path);
  }
  const publicField = path[0] === "id" || context.paths.some((prefix) => (
    prefix.length > 0 && prefix.every((key, index) => key === path[index])
  ));
  context.publicFields.set(field, publicField);
  return publicField;
}

function project(value: unknown, paths: readonly (readonly string[])[]): unknown {
  if (Array.isArray(value)) return value.map((item) => project(item, paths)).filter((item) => item !== undefined);
  if (!isRecord(value)) return undefined;
  return projectFields(value, paths);
}

function projectFields(fields: Fields, paths: readonly (readonly string[])[]): Fields {
  return Object.fromEntries(Object.entries(fields).flatMap(([name, value]) => {
    const matching = paths.filter(([key]) => key === name);
    if (matching.some((path) => path.length === 1)) return [[name, value]];
    if (matching.length === 0) return [];
    const child = project(value, matching.map((path) => path.slice(1)));
    return child === undefined ? [] : [[name, child]];
  }));
}

/** The record's public fields, with allowed subtrees and the containers of allowed nested fields. */
export function publicFieldsOf(site: Site | undefined, collection: string, fields: Fields): Fields {
  const context = contextOf(site, collection);
  if (context?.paths === undefined) return fields;
  const cached = context.projections.get(fields);
  if (cached !== undefined) return cached;
  const projected = projectFields(fields, context.paths);
  context.projections.set(fields, projected);
  return projected;
}
