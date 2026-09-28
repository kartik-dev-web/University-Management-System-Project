import { Router } from "express";
import { z } from "zod/v4";
import { db, departmentsTable, usersTable, coursesTable } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";
import { authenticate, requireRole } from "../middlewares/auth";
import { validateBody } from "../middlewares/validate";

const router = Router();

const departmentSchema = z.object({
  name: z.string().min(1),
  code: z.string().min(1),
  description: z.string().optional().nullable(),
  headId: z.number().int().optional().nullable(),
});

async function formatDept(d: typeof departmentsTable.$inferSelect) {
  let headName: string | null = null;
  if (d.headId) {
    const [h] = await db.select({ name: usersTable.name }).from(usersTable).where(eq(usersTable.id, d.headId)).limit(1);
    headName = h?.name ?? null;
  }
  const [{ sc }] = await db.select({ sc: sql<number>`count(*)::int` }).from(usersTable).where(and(eq(usersTable.departmentId, d.id), eq(usersTable.role, "student")));
  const [{ fc }] = await db.select({ fc: sql<number>`count(*)::int` }).from(usersTable).where(and(eq(usersTable.departmentId, d.id), eq(usersTable.role, "faculty")));
  const [{ cc }] = await db.select({ cc: sql<number>`count(*)::int` }).from(coursesTable).where(eq(coursesTable.departmentId, d.id));
  return { id: d.id, name: d.name, code: d.code, description: d.description ?? null, headId: d.headId ?? null, headName, studentCount: sc, facultyCount: fc, courseCount: cc, createdAt: d.createdAt.toISOString() };
}

router.get("/", authenticate, async (_req, res) => {
  const rows = await db.select().from(departmentsTable).orderBy(departmentsTable.name);
  const data = await Promise.all(rows.map(formatDept));
  res.json(data);
});

router.post("/", authenticate, requireRole("admin"), validateBody(departmentSchema), async (req, res) => {
  const { name, code, description, headId } = req.body;
  const [d] = await db.insert(departmentsTable).values({ name, code, description, headId: headId ?? null }).returning();
  res.status(201).json(await formatDept(d));
});

router.get("/:id", authenticate, async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const [d] = await db.select().from(departmentsTable).where(eq(departmentsTable.id, id)).limit(1);
  if (!d) { res.status(404).json({ error: "Department not found" }); return; }
  res.json(await formatDept(d));
});

router.patch("/:id", authenticate, requireRole("admin"), validateBody(departmentSchema.partial()), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const { name, code, description, headId } = req.body;
  const update: Record<string, unknown> = {};
  if (name !== undefined) update.name = name;
  if (code !== undefined) update.code = code;
  if (description !== undefined) update.description = description;
  if (headId !== undefined) update.headId = headId;
  const [d] = await db.update(departmentsTable).set(update).where(eq(departmentsTable.id, id)).returning();
  if (!d) { res.status(404).json({ error: "Department not found" }); return; }
  res.json(await formatDept(d));
});

router.delete("/:id", authenticate, requireRole("admin"), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  await db.delete(departmentsTable).where(eq(departmentsTable.id, id));
  res.json({ message: "Department deleted" });
});

export default router;
