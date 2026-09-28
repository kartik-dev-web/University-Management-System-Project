import { Router } from "express";
import { z } from "zod/v4";
import { db, semestersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { authenticate, requireRole } from "../middlewares/auth";
import { validateBody } from "../middlewares/validate";

const router = Router();

const semesterSchema = z.object({
  name: z.string().min(1),
  startDate: z.string().min(1),
  endDate: z.string().min(1),
  isActive: z.boolean().optional(),
});

router.get("/", authenticate, async (_req, res) => {
  const rows = await db.select().from(semestersTable).orderBy(semestersTable.startDate);
  res.json(rows.map(s => ({ id: s.id, name: s.name, startDate: s.startDate, endDate: s.endDate, isActive: s.isActive, createdAt: s.createdAt.toISOString() })));
});

router.post("/", authenticate, requireRole("admin"), validateBody(semesterSchema), async (req, res) => {
  const { name, startDate, endDate, isActive } = req.body;
  const [s] = await db.insert(semestersTable).values({ name, startDate, endDate, isActive: isActive ?? false }).returning();
  res.status(201).json({ id: s.id, name: s.name, startDate: s.startDate, endDate: s.endDate, isActive: s.isActive, createdAt: s.createdAt.toISOString() });
});

router.patch("/:id", authenticate, requireRole("admin"), validateBody(semesterSchema.partial()), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const { name, startDate, endDate, isActive } = req.body;
  const update: Record<string, unknown> = {};
  if (name !== undefined) update.name = name;
  if (startDate !== undefined) update.startDate = startDate;
  if (endDate !== undefined) update.endDate = endDate;
  if (isActive !== undefined) update.isActive = isActive;
  const [s] = await db.update(semestersTable).set(update).where(eq(semestersTable.id, id)).returning();
  if (!s) { res.status(404).json({ error: "Semester not found" }); return; }
  res.json({ id: s.id, name: s.name, startDate: s.startDate, endDate: s.endDate, isActive: s.isActive, createdAt: s.createdAt.toISOString() });
});

router.delete("/:id", authenticate, requireRole("admin"), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  await db.delete(semestersTable).where(eq(semestersTable.id, id));
  res.json({ message: "Semester deleted" });
});

export default router;
