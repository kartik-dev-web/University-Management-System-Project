import { Router } from "express";
import { z } from "zod/v4";
import { db, marksTable, usersTable, coursesTable } from "@workspace/db";
import { eq, and, sql, inArray } from "drizzle-orm";
import { authenticate, requireRole } from "../middlewares/auth";
import { validateBody } from "../middlewares/validate";
import { logAudit } from "../lib/audit";

const router = Router();

const createMarkSchema = z.object({
  studentId: z.number().int(),
  courseId: z.number().int(),
  examType: z.enum(["midterm", "internal", "assignment", "final"]),
  marksObtained: z.number().min(0),
  maxMarks: z.number().positive(),
  grade: z.string().optional(),
  remarks: z.string().optional().nullable(),
});

const updateMarkSchema = z.object({
  marksObtained: z.number().min(0),
  maxMarks: z.number().positive(),
  grade: z.string().optional(),
  remarks: z.string().optional().nullable(),
}).partial();

function computeGrade(pct: number): string {
  if (pct >= 90) return "O";
  if (pct >= 80) return "A+";
  if (pct >= 70) return "A";
  if (pct >= 60) return "B+";
  if (pct >= 50) return "B";
  if (pct >= 40) return "C";
  return "F";
}

async function formatMark(m: typeof marksTable.$inferSelect) {
  const [student] = await db.select({ name: usersTable.name }).from(usersTable).where(eq(usersTable.id, m.studentId)).limit(1);
  const [course] = await db.select({ name: coursesTable.name }).from(coursesTable).where(eq(coursesTable.id, m.courseId)).limit(1);
  return { id: m.id, studentId: m.studentId, studentName: student?.name ?? "", courseId: m.courseId, courseName: course?.name ?? "", examType: m.examType, marksObtained: m.marksObtained, maxMarks: m.maxMarks, grade: m.grade ?? null, remarks: m.remarks ?? null, createdAt: m.createdAt.toISOString() };
}

router.get("/", authenticate, async (req, res) => {
  const { courseId, studentId, examType } = req.query as Record<string, string>;
  const conditions = [];
  if (examType) conditions.push(eq(marksTable.examType, examType));

  if (req.user!.role === "student") {
    conditions.push(eq(marksTable.studentId, req.user!.userId));
    if (courseId) conditions.push(eq(marksTable.courseId, parseInt(courseId, 10)));
  } else if (req.user!.role === "faculty") {
    const myCourses = await db.select({ id: coursesTable.id }).from(coursesTable).where(eq(coursesTable.facultyId, req.user!.userId));
    const myCourseIds = myCourses.map(c => c.id);
    if (courseId) {
      const requestedId = parseInt(courseId, 10);
      if (!myCourseIds.includes(requestedId)) { res.json([]); return; }
      conditions.push(eq(marksTable.courseId, requestedId));
    } else {
      if (myCourseIds.length === 0) { res.json([]); return; }
      conditions.push(inArray(marksTable.courseId, myCourseIds));
    }
    if (studentId) conditions.push(eq(marksTable.studentId, parseInt(studentId, 10)));
  } else {
    if (courseId) conditions.push(eq(marksTable.courseId, parseInt(courseId, 10)));
    if (studentId) conditions.push(eq(marksTable.studentId, parseInt(studentId, 10)));
  }

  const rows = await db.select().from(marksTable).where(conditions.length > 0 ? and(...conditions) : undefined).orderBy(marksTable.createdAt);
  res.json(await Promise.all(rows.map(formatMark)));
});

router.post("/", authenticate, requireRole("admin", "faculty"), validateBody(createMarkSchema), async (req, res) => {
  const { studentId, courseId, examType, marksObtained, maxMarks, grade, remarks } = req.body;
  if (req.user!.role === "faculty") {
    const [course] = await db.select({ facultyId: coursesTable.facultyId }).from(coursesTable).where(eq(coursesTable.id, courseId)).limit(1);
    if (!course || course.facultyId !== req.user!.userId) {
      res.status(403).json({ error: "You can only enter marks for your own courses" });
      return;
    }
  }
  const computedGrade = grade ?? computeGrade((marksObtained / maxMarks) * 100);
  const [m] = await db.insert(marksTable).values({ studentId, courseId, examType, marksObtained, maxMarks, grade: computedGrade, remarks }).returning();
  await logAudit(req, "mark.create", "mark", m.id, { studentId, courseId, examType, marksObtained, maxMarks });
  res.status(201).json(await formatMark(m));
});

router.patch("/:id", authenticate, requireRole("admin", "faculty"), validateBody(updateMarkSchema), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const [existing] = await db.select().from(marksTable).where(eq(marksTable.id, id)).limit(1);
  if (!existing) { res.status(404).json({ error: "Mark not found" }); return; }
  if (req.user!.role === "faculty") {
    const [course] = await db.select({ facultyId: coursesTable.facultyId }).from(coursesTable).where(eq(coursesTable.id, existing.courseId)).limit(1);
    if (!course || course.facultyId !== req.user!.userId) {
      res.status(403).json({ error: "You can only edit marks for your own courses" });
      return;
    }
  }
  const { marksObtained, maxMarks, grade, remarks } = req.body;
  const update: Record<string, unknown> = {};
  if (marksObtained !== undefined) update.marksObtained = marksObtained;
  if (maxMarks !== undefined) update.maxMarks = maxMarks;
  if (grade !== undefined) update.grade = grade;
  if (remarks !== undefined) update.remarks = remarks;
  if (marksObtained !== undefined && maxMarks !== undefined && !grade) {
    update.grade = computeGrade((marksObtained / maxMarks) * 100);
  }
  const [m] = await db.update(marksTable).set(update).where(eq(marksTable.id, id)).returning();
  if (!m) { res.status(404).json({ error: "Mark not found" }); return; }
  await logAudit(req, "mark.update", "mark", m.id, { fields: Object.keys(update) });
  res.json(await formatMark(m));
});

router.get("/results", authenticate, async (req, res) => {
  const { studentId, semesterId } = req.query as Record<string, string>;
  const conditions = [];
  if (req.user!.role === "student") {
    conditions.push(eq(marksTable.studentId, req.user!.userId));
  } else if (studentId) {
    conditions.push(eq(marksTable.studentId, parseInt(studentId, 10)));
  }

  const rows = await db.select().from(marksTable).where(conditions.length > 0 ? and(...conditions) : undefined);
  const grouped = new Map<string, { studentId: number; courseId: number; marks: typeof marksTable.$inferSelect[] }>();
  for (const r of rows) {
    const key = `${r.studentId}-${r.courseId}`;
    if (!grouped.has(key)) grouped.set(key, { studentId: r.studentId, courseId: r.courseId, marks: [] });
    grouped.get(key)!.marks.push(r);
  }

  const result = await Promise.all(Array.from(grouped.values()).map(async (g) => {
    const [student] = await db.select({ name: usersTable.name, rollNumber: usersTable.rollNumber }).from(usersTable).where(eq(usersTable.id, g.studentId)).limit(1);
    const [course] = await db.select({ name: coursesTable.name, semesterId: coursesTable.semesterId }).from(coursesTable).where(eq(coursesTable.id, g.courseId)).limit(1);
    if (semesterId && course?.semesterId !== parseInt(semesterId, 10)) return null;
    const totalMarks = g.marks.reduce((s, m) => s + m.marksObtained, 0);
    const maxTotalMarks = g.marks.reduce((s, m) => s + m.maxMarks, 0);
    const percentage = maxTotalMarks > 0 ? parseFloat(((totalMarks / maxTotalMarks) * 100).toFixed(2)) : 0;
    const grade = computeGrade(percentage);
    const cgpa = parseFloat((percentage / 10).toFixed(2));
    return { studentId: g.studentId, studentName: student?.name ?? "", rollNumber: student?.rollNumber ?? null, courseId: g.courseId, courseName: course?.name ?? "", totalMarks, maxTotalMarks, percentage, grade, cgpa };
  }));
  res.json(result.filter(Boolean));
});

export default router;
