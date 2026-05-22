import { Router } from "express";
import { db, marksTable, usersTable, coursesTable } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";
import { authenticate } from "../middlewares/auth";

const router = Router();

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
  if (courseId) conditions.push(eq(marksTable.courseId, parseInt(courseId, 10)));
  if (studentId) conditions.push(eq(marksTable.studentId, parseInt(studentId, 10)));
  if (examType) conditions.push(eq(marksTable.examType, examType));
  const rows = await db.select().from(marksTable).where(conditions.length > 0 ? and(...conditions) : undefined).orderBy(marksTable.createdAt);
  res.json(await Promise.all(rows.map(formatMark)));
});

router.post("/", authenticate, async (req, res) => {
  const { studentId, courseId, examType, marksObtained, maxMarks, grade, remarks } = req.body;
  if (!studentId || !courseId || !examType || marksObtained == null || !maxMarks) {
    res.status(400).json({ error: "studentId, courseId, examType, marksObtained, maxMarks required" }); return;
  }
  const computedGrade = grade ?? computeGrade((marksObtained / maxMarks) * 100);
  const [m] = await db.insert(marksTable).values({ studentId, courseId, examType, marksObtained, maxMarks, grade: computedGrade, remarks }).returning();
  res.status(201).json(await formatMark(m));
});

router.patch("/:id", authenticate, async (req, res) => {
  const id = parseInt(req.params.id, 10);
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
  res.json(await formatMark(m));
});

router.get("/results", authenticate, async (req, res) => {
  const { studentId, semesterId } = req.query as Record<string, string>;
  const conditions = [];
  if (studentId) conditions.push(eq(marksTable.studentId, parseInt(studentId, 10)));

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
