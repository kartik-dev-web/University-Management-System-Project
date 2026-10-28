import { Router } from "express";
import { z } from "zod/v4";
import { DepartmentModel, UserModel, CourseModel, type Department } from "@workspace/db";
import { authenticate, requireRole } from "../middlewares/auth";
import { validateBody } from "../middlewares/validate";
import { lookup, nameOf, countBy } from "../lib/lookup";

const router = Router();

const departmentSchema = z.object({
  name: z.string().min(1),
  code: z.string().min(1),
  description: z.string().optional().nullable(),
  headId: z.number().int().optional().nullable(),
});

async function formatDepts(depts: Department[]) {
  const ids = depts.map(d => d.id);
  const [heads, students, faculty, courses] = await Promise.all([
    lookup(UserModel, depts.map(d => d.headId), ["name"]),
    countBy(UserModel, "departmentId", ids, { role: "student" }),
    countBy(UserModel, "departmentId", ids, { role: "faculty" }),
    countBy(CourseModel, "departmentId", ids),
  ]);
  return depts.map(d => ({
    id: d.id, name: d.name, code: d.code, description: d.description ?? null, headId: d.headId ?? null,
    headName: nameOf(heads, d.headId),
    studentCount: students.get(d.id) ?? 0, facultyCount: faculty.get(d.id) ?? 0, courseCount: courses.get(d.id) ?? 0,
    createdAt: d.createdAt.toISOString(),
  }));
}

router.get("/", authenticate, async (_req, res) => {
  const rows = await DepartmentModel.find().sort({ name: 1 }).collation({ locale: "en" }).lean();
  res.json(await formatDepts(rows));
});

router.post("/", authenticate, requireRole("admin"), validateBody(departmentSchema), async (req, res) => {
  const { name, code, description, headId } = req.body;
  const d = (await DepartmentModel.create({ name, code, description, headId: headId ?? null })).toObject();
  res.status(201).json((await formatDepts([d]))[0]);
});

router.get("/:id", authenticate, async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const d = await DepartmentModel.findOne({ id }).lean();
  if (!d) { res.status(404).json({ error: "Department not found" }); return; }
  res.json((await formatDepts([d]))[0]);
});

router.patch("/:id", authenticate, requireRole("admin"), validateBody(departmentSchema.partial()), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const { name, code, description, headId } = req.body;
  const update: Record<string, unknown> = {};
  if (name !== undefined) update.name = name;
  if (code !== undefined) update.code = code;
  if (description !== undefined) update.description = description;
  if (headId !== undefined) update.headId = headId;
  const d = await DepartmentModel.findOneAndUpdate({ id }, { $set: update }, { returnDocument: "after", runValidators: true }).lean();
  if (!d) { res.status(404).json({ error: "Department not found" }); return; }
  res.json((await formatDepts([d]))[0]);
});

router.delete("/:id", authenticate, requireRole("admin"), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  await DepartmentModel.deleteOne({ id });
  res.json({ message: "Department deleted" });
});

export default router;
