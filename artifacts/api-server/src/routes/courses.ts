import { Router } from "express";
import { z } from "zod/v4";
import { db, coursesTable, departmentsTable, semestersTable, usersTable, enrollmentsTable } from "@workspace/db";
import { eq, ilike, and, sql, inArray } from "drizzle-orm";
import { authenticate, requireRole } from "../middlewares/auth";
import { validateBody } from "../middlewares/validate";

const router = Router();

const courseSchema = z.object({
  name: z.string().min(1),
  code: z.string().min(1),
  credits: z.number().int().positive(),
  departmentId: z.number().int().optional().nullable(),
  semesterId: z.number().int().optional().nullable(),
  facultyId: z.number().int().optional().nullable(),
  description: z.string().optional().nullable(),
});

const enrollSchema = z.object({
  studentId: z.number().int(),
});

async function formatCourse(c: typeof coursesTable.$inferSelect) {
  let departmentName: string | null = null;
  if (c.departmentId) {
    const [d] = await db.select({ name: departmentsTable.name }).from(departmentsTable).where(eq(departmentsTable.id, c.departmentId)).limit(1);
    departmentName = d?.name ?? null;
  }
  let semesterName: string | null = null;
  if (c.semesterId) {
    const [s] = await db.select({ name: semestersTable.name }).from(semestersTable).where(eq(semestersTable.id, c.semesterId)).limit(1);
    semesterName = s?.name ?? null;
  }
  let facultyName: string | null = null;
  if (c.facultyId) {
    const [f] = await db.select({ name: usersTable.name }).from(usersTable).where(eq(usersTable.id, c.facultyId)).limit(1);
    facultyName = f?.name ?? null;
  }
  const [{ studentCount }] = await db.select({ studentCount: sql<number>`count(*)::int` }).from(enrollmentsTable).where(eq(enrollmentsTable.courseId, c.id));
  return { id: c.id, name: c.name, code: c.code, credits: c.credits, departmentId: c.departmentId ?? null, departmentName, semesterId: c.semesterId ?? null, semesterName, facultyId: c.facultyId ?? null, facultyName, description: c.description ?? null, studentCount, createdAt: c.createdAt.toISOString() };
}

router.get("/", authenticate, async (req, res) => {
  const { departmentId, semesterId, search } = req.query as Record<string, string>;
  const conditions = [];
  if (departmentId) conditions.push(eq(coursesTable.departmentId, parseInt(departmentId, 10)));
  if (semesterId) conditions.push(eq(coursesTable.semesterId, parseInt(semesterId, 10)));
  if (search) conditions.push(ilike(coursesTable.name, `%${search}%`));
  const rows = await db.select().from(coursesTable).where(conditions.length > 0 ? and(...conditions) : undefined).orderBy(coursesTable.name);
  res.json(await Promise.all(rows.map(formatCourse)));
});

router.post("/", authenticate, requireRole("admin"), validateBody(courseSchema), async (req, res) => {
  const { name, code, credits, departmentId, semesterId, facultyId, description } = req.body;
  const [c] = await db.insert(coursesTable).values({ name, code, credits, departmentId: departmentId ?? null, semesterId: semesterId ?? null, facultyId: facultyId ?? null, description }).returning();
  res.status(201).json(await formatCourse(c));
});

router.get("/my", authenticate, async (req, res) => {
  const userId = req.user!.userId;
  const role = req.user!.role;
  let rows;
  if (role === "faculty") {
    rows = await db.select().from(coursesTable).where(eq(coursesTable.facultyId, userId));
  } else {
    const enrollments = await db.select({ courseId: enrollmentsTable.courseId }).from(enrollmentsTable).where(eq(enrollmentsTable.studentId, userId));
    const ids = enrollments.map(e => e.courseId);
    rows = ids.length > 0 ? await db.select().from(coursesTable).where(inArray(coursesTable.id, ids)) : [];
  }
  res.json(await Promise.all(rows.map(formatCourse)));
});

router.get("/:id", authenticate, async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const [c] = await db.select().from(coursesTable).where(eq(coursesTable.id, id)).limit(1);
  if (!c) { res.status(404).json({ error: "Course not found" }); return; }
  res.json(await formatCourse(c));
});

router.patch("/:id", authenticate, requireRole("admin"), validateBody(courseSchema.partial()), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const { name, code, credits, departmentId, semesterId, facultyId, description } = req.body;
  const update: Record<string, unknown> = {};
  if (name !== undefined) update.name = name;
  if (code !== undefined) update.code = code;
  if (credits !== undefined) update.credits = credits;
  if (departmentId !== undefined) update.departmentId = departmentId;
  if (semesterId !== undefined) update.semesterId = semesterId;
  if (facultyId !== undefined) update.facultyId = facultyId;
  if (description !== undefined) update.description = description;
  const [c] = await db.update(coursesTable).set(update).where(eq(coursesTable.id, id)).returning();
  if (!c) { res.status(404).json({ error: "Course not found" }); return; }
  res.json(await formatCourse(c));
});

router.delete("/:id", authenticate, requireRole("admin"), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  await db.delete(coursesTable).where(eq(coursesTable.id, id));
  res.json({ message: "Course deleted" });
});

router.get("/:id/students", authenticate, requireRole("admin", "faculty"), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const enrollments = await db.select({ studentId: enrollmentsTable.studentId }).from(enrollmentsTable).where(eq(enrollmentsTable.courseId, id));
  const ids = enrollments.map(e => e.studentId);
  if (ids.length === 0) { res.json([]); return; }
  const rows = await db.select().from(usersTable).where(inArray(usersTable.id, ids));
  res.json(rows.map(u => ({ id: u.id, name: u.name, email: u.email, role: u.role, phone: u.phone ?? null, avatar: u.avatar ?? null, departmentId: u.departmentId ?? null, departmentName: null, rollNumber: u.rollNumber ?? null, employeeId: u.employeeId ?? null, semesterId: u.semesterId ?? null, semesterName: null, isActive: u.isActive, createdAt: u.createdAt.toISOString() })));
});

router.post("/:id/enroll", authenticate, requireRole("admin"), validateBody(enrollSchema), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const { studentId } = req.body;
  await db.insert(enrollmentsTable).values({ courseId: id, studentId }).onConflictDoNothing();
  res.status(201).json({ message: "Student enrolled" });
});

export default router;
