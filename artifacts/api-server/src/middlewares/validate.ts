import { Request, Response, NextFunction } from "express";
import { z } from "zod/v4";

export function validateBody<T>(schema: z.ZodType<T>) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({ error: "Validation failed", details: result.error.issues });
      return;
    }
    req.body = result.data;
    next();
  };
}
