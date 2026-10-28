import { Request, Response, NextFunction } from "express";
import { connectDb } from "@workspace/db";

// Serverless handlers have no startup hook, so each request makes sure the
// (cached) MongoDB connection exists before touching a model.
export async function ensureDb(_req: Request, _res: Response, next: NextFunction) {
  await connectDb();
  next();
}
