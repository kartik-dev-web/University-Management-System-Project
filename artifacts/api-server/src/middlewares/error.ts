import { Request, Response, NextFunction } from "express";

interface MongoError extends Error {
  code?: number;
  keyPattern?: Record<string, unknown>;
  errors?: Record<string, { message: string; path: string }>;
}

// Translates database errors into the JSON error shape the API already uses,
// instead of leaking driver details through Express' default HTML 500 page.
export function errorHandler(err: MongoError, req: Request, res: Response, _next: NextFunction) {
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern ?? {})[0];
    res.status(409).json({ error: field ? `A record with this ${field} already exists` : "Duplicate value" });
    return;
  }
  if (err.name === "ValidationError" && err.errors) {
    res.status(400).json({
      error: "Validation failed",
      details: Object.values(err.errors).map((e) => ({ path: [e.path], message: e.message })),
    });
    return;
  }
  // A path/query value that can't be cast to the field's type, e.g. GET /users/abc.
  if (err.name === "CastError") {
    res.status(400).json({ error: "Invalid request parameter" });
    return;
  }
  req.log?.error({ err }, "Unhandled error");
  res.status(500).json({ error: "Internal server error" });
}
