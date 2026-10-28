import { Router } from "express";
import { z } from "zod/v4";
import { SemesterModel, type Semester } from "@workspace/db";
import { authenticate, requireRole } from "../middlewares/auth";
import { validateBody } from "../middlewares/validate";

const router = Router();

const semesterSchema = z.object({
  name: z.string().min(1),
  startDate: z.string().min(1),
  endDate: z.string().min(1),
  isActive: z.boolean().optional(),
});

function formatSemester(s: Semester) {
  return { id: s.id, name: s.name, startDate: s.startDate, endDate: s.endDate, isActive: s.isActive, createdAt: s.createdAt.toISOString() };
}

router.get("/", authenticate, async (_req, res) => {
  const rows = await SemesterModel.find().sort({ startDate: 1, id: 1 }).lean();
  res.json(rows.map(formatSemester));
});

router.post("/", authenticate, requireRole("admin"), validateBody(semesterSchema), async (req, res) => {
  const { name, startDate, endDate, isActive } = req.body;
  const s = (await SemesterModel.create({ name, startDate, endDate, isActive: isActive ?? false })).toObject();
  res.status(201).json(formatSemester(s));
});

router.patch("/:id", authenticate, requireRole("admin"), validateBody(semesterSchema.partial()), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const { name, startDate, endDate, isActive } = req.body;
  const update: Record<string, unknown> = {};
  if (name !== undefined) update.name = name;
  if (startDate !== undefined) update.startDate = startDate;
  if (endDate !== undefined) update.endDate = endDate;
  if (isActive !== undefined) update.isActive = isActive;
  const s = await SemesterModel.findOneAndUpdate({ id }, { $set: update }, { returnDocument: "after", runValidators: true }).lean();
  if (!s) { res.status(404).json({ error: "Semester not found" }); return; }
  res.json(formatSemester(s));
});

router.delete("/:id", authenticate, requireRole("admin"), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  await SemesterModel.deleteOne({ id });
  res.json({ message: "Semester deleted" });
});

export default router;
