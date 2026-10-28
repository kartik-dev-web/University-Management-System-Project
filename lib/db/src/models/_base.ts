import { Schema, type SchemaDefinition } from "mongoose";
import { nextId } from "../counters";

export interface BaseDoc {
  id: number;
  createdAt: Date;
  updatedAt: Date;
}

// Nullable fields default to null and Mongoose still runs custom validators on
// null, so these let null through; `required` is what rejects missing values.
export const isInt = {
  validator: (v: number | null) => v == null || Number.isInteger(v),
  message: "{PATH} must be an integer",
};

export const isPositive = {
  validator: (v: number | null) => v == null || v > 0,
  message: "{PATH} must be greater than 0",
};

/**
 * Builds a collection schema with the conventions every entity shares: an
 * auto-assigned integer `id`, `createdAt`/`updatedAt` timestamps, and no
 * `__v` version key. `counter` names the sequence the ids are drawn from.
 */
export function buildSchema<T>(
  counter: string,
  collection: string,
  definition: SchemaDefinition,
  options: { updatedAt?: boolean } = {},
): Schema<T> {
  const schema = new Schema<T>(
    { id: { type: Number, required: true, unique: true, immutable: true, validate: isInt }, ...definition },
    {
      collection,
      timestamps: { createdAt: true, updatedAt: options.updatedAt ?? true },
      versionKey: false,
      // Keep the numeric `id` path; Mongoose's default string `id` virtual would shadow it.
      id: false,
      // Preserve empty objects such as `metadata: {}` instead of dropping them.
      minimize: false,
    },
  );
  schema.pre("validate", async function () {
    if (this.isNew && this.get("id") == null) this.set("id", await nextId(counter));
  });
  return schema;
}
