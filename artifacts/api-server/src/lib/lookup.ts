import type { Model, QueryFilter } from "mongoose";

type MaybeId = number | null | undefined;

/**
 * Fetches the records with the given ids in a single query and indexes them by
 * id. Used to resolve names for lists (e.g. student/course names on marks)
 * without one round trip per row.
 */
export async function lookup<T extends { id: number }, K extends keyof T>(
  model: Model<T>,
  ids: Iterable<MaybeId>,
  fields: K[],
): Promise<Map<number, Pick<T, K | "id">>> {
  const unique = [...new Set([...ids].filter((v): v is number => typeof v === "number"))];
  if (unique.length === 0) return new Map();
  const rows = (await model
    .find({ id: { $in: unique } } as QueryFilter<T>, [...fields, "id"].join(" "))
    .lean()) as unknown as Pick<T, K | "id">[];
  return new Map(rows.map((row) => [row.id, row]));
}

/** Name of the looked-up record, or null when there is no id or no such record. */
export function nameOf(map: Map<number, { name: string }>, id: MaybeId): string | null {
  return id == null ? null : (map.get(id)?.name ?? null);
}

export function escapeRegex(text: unknown): string {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Case-insensitive "contains" matcher with user input escaped, the equivalent of SQL `ILIKE '%x%'`. */
export function containsRegex(text: unknown): RegExp {
  return new RegExp(escapeRegex(text), "i");
}

/** Parses ?page=&limit=, falling back to the defaults for anything that isn't a positive integer. */
export function parsePaging(page: unknown, limit: unknown, defaults = { page: 1, limit: 20 }) {
  const toPositiveInt = (value: unknown, fallback: number) => {
    const n = parseInt(String(value), 10);
    return Number.isInteger(n) && n > 0 ? n : fallback;
  };
  const pageNum = toPositiveInt(page, defaults.page);
  const limitNum = toPositiveInt(limit, defaults.limit);
  return { pageNum, limitNum, offset: (pageNum - 1) * limitNum };
}

/** Counts documents per value of `field`, restricted to `ids`. */
export async function countBy(
  model: Model<any>,
  field: string,
  ids: number[],
  extraMatch: Record<string, unknown> = {},
): Promise<Map<number, number>> {
  if (ids.length === 0) return new Map();
  const rows = await model.aggregate<{ _id: number; n: number }>([
    { $match: { ...extraMatch, [field]: { $in: ids } } },
    { $group: { _id: `$${field}`, n: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [r._id, r.n]));
}
