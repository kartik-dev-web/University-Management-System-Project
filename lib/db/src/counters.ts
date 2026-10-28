import mongoose, { Schema } from "mongoose";

// MongoDB has no SERIAL columns. The REST API (and the generated frontend
// client) identify every record by a small integer id, so each collection draws
// its ids from an atomically incremented counter document instead of ObjectIds.
interface CounterDoc {
  _id: string;
  seq: number;
}

const counterSchema = new Schema<CounterDoc>(
  { _id: { type: String, required: true }, seq: { type: Number, required: true, default: 0 } },
  { versionKey: false, collection: "counters" },
);

const CounterModel = mongoose.model<CounterDoc>("Counter", counterSchema);

/** Reserves `count` consecutive ids for `name` and returns them in ascending order. */
export async function nextIds(name: string, count: number): Promise<number[]> {
  if (count <= 0) return [];
  const counter = await CounterModel.findOneAndUpdate(
    { _id: name },
    { $inc: { seq: count } },
    { upsert: true, returnDocument: "after" },
  ).lean<CounterDoc>();
  const last = counter!.seq;
  return Array.from({ length: count }, (_, i) => last - count + 1 + i);
}

export async function nextId(name: string): Promise<number> {
  const [id] = await nextIds(name, 1);
  return id;
}
