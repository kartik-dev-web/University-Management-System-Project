import { Router } from "express";
import { z } from "zod/v4";
import { db, attendanceTable, usersTable, coursesTable } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";
import { authenticate, requireRole } from "../middlewares/auth";
import { validateBody } from "../middlewares/validate";
import { logAudit } from "../lib/audit";

const router = Router();

const markAttendanceSchema = z.object({
  courseId: z.number().int(),
  date: z.string().min(1),
  records: z.array(z.object({
    studentId: z.number().int(),
    status: z.enum(["present", "absent", "late"]),
  })).min(1),
});

router.get("/", authenticate, async (req, res) => {
  const { courseId, studentId, date, month } = req.query as Record<string, string>;
  const conditions = [];
  if (courseId) conditions.push(eq(attendanceTable.courseId, parseInt(courseId, 10)));
  if (studentId) conditions.push(eq(attendanceTable.studentId, parseInt(studentId, 10)));
  if (date) conditions.push(eq(attendanceTable.date, date));
  if (month) conditions.push(sql`${attendanceTable.date} LIKE ${month + "%"}`);
  const rows = await db.select().from(attendanceTable).where(conditions.length > 0 ? and(...conditions) : undefined).orderBy(attendanceTable.date);

  const result = await Promise.all(rows.map(async (a) => {
    const [student] = await db.select({ name: usersTable.name }).from(usersTable).where(eq(usersTable.id, a.studentId)).limit(1);
    const [course] = await db.select({ name: coursesTable.name }).from(coursesTable).where(eq(coursesTable.id, a.courseId)).limit(1);
    let markedByName: string | null = null;
    if (a.markedBy) {
      const [mb] = await db.select({ name: usersTable.name }).from(usersTable).where(eq(usersTable.id, a.markedBy)).limit(1);
      markedByName = mb?.name ?? null;
    }
    return { id: a.id, studentId: a.studentId, studentName: student?.name ?? "", courseId: a.courseId, courseName: course?.name ?? "", date: a.date, status: a.status, markedBy: a.markedBy ?? null, markedByName, createdAt: a.createdAt.toISOString() };
  }));
  res.json(result);
});

router.post("/", authenticate, requireRole("admin", "faculty"), validateBody(markAttendanceSchema), async (req, res) => {
  const { courseId, date, records } = req.body as { courseId: number; date: string; records: Array<{ studentId: number; status: string }> };

  if (req.user!.role === "faculty") {
    const [course] = await db.select({ facultyId: coursesTable.facultyId }).from(coursesTable).where(eq(coursesTable.id, courseId)).limit(1);
    if (!course || course.facultyId !== req.user!.userId) {
      res.status(403).json({ error: "You can only mark attendance for your own courses" });
      return;
    }
  }

  const markedBy = req.user!.userId;

  for (const record of records) {
    const existing = await db.select().from(attendanceTable).where(and(eq(attendanceTable.studentId, record.studentId), eq(attendanceTable.courseId, courseId), eq(attendanceTable.date, date))).limit(1);
    if (existing.length > 0) {
      await db.update(attendanceTable).set({ status: record.status, markedBy }).where(eq(attendanceTable.id, existing[0].id));
    } else {
      await db.insert(attendanceTable).values({ studentId: record.studentId, courseId, date, status: record.status, markedBy });
    }
  }
  await logAudit(req, "attendance.mark", "course", courseId, { date, recordCount: records.length });
  res.status(201).json({ message: "Attendance marked successfully" });
});

router.get("/summary", authenticate, async (req, res) => {
  const { courseId, studentId } = req.query as Record<string, string>;
  const conditions = [];
  if (courseId) conditions.push(eq(attendanceTable.courseId, parseInt(courseId, 10)));
  if (studentId) conditions.push(eq(attendanceTable.studentId, parseInt(studentId, 10)));

  const rows = await db.select({ studentId: attendanceTable.studentId, courseId: attendanceTable.courseId, status: attendanceTable.status, count: sql<number>`count(*)::int` })
    .from(attendanceTable).where(conditions.length > 0 ? and(...conditions) : undefined)
    .groupBy(attendanceTable.studentId, attendanceTable.courseId, attendanceTable.status);

  const grouped = new Map<string, { studentId: number; courseId: number; present: number; absent: number; late: number }>();
  for (const r of rows) {
    const key = `${r.studentId}-${r.courseId}`;
    if (!grouped.has(key)) grouped.set(key, { studentId: r.studentId, courseId: r.courseId, present: 0, absent: 0, late: 0 });
    const g = grouped.get(key)!;
    if (r.status === "present") g.present = r.count;
    else if (r.status === "absent") g.absent = r.count;
    else if (r.status === "late") g.late = r.count;
  }

  const result = await Promise.all(Array.from(grouped.values()).map(async (g) => {
    const [student] = await db.select({ name: usersTable.name, rollNumber: usersTable.rollNumber }).from(usersTable).where(eq(usersTable.id, g.studentId)).limit(1);
    const [course] = await db.select({ name: coursesTable.name }).from(coursesTable).where(eq(coursesTable.id, g.courseId)).limit(1);
    const totalClasses = g.present + g.absent + g.late;
    return { studentId: g.studentId, studentName: student?.name ?? "", rollNumber: student?.rollNumber ?? null, courseId: g.courseId, courseName: course?.name ?? "", totalClasses, present: g.present, absent: g.absent, late: g.late, percentage: totalClasses > 0 ? Math.round((g.present / totalClasses) * 100) : 0 };
  }));
  res.json(result);
});

router.get("/defaulters", authenticate, async (req, res) => {
  const { courseId, threshold = "75" } = req.query as Record<string, string>;
  const thresholdNum = parseInt(threshold, 10);
  const conditions = [];
  if (courseId) conditions.push(eq(attendanceTable.courseId, parseInt(courseId, 10)));

  const rows = await db.select({ studentId: attendanceTable.studentId, courseId: attendanceTable.courseId, status: attendanceTable.status, count: sql<number>`count(*)::int` })
    .from(attendanceTable).where(conditions.length > 0 ? and(...conditions) : undefined)
    .groupBy(attendanceTable.studentId, attendanceTable.courseId, attendanceTable.status);

  const grouped = new Map<string, { studentId: number; courseId: number; present: number; absent: number; late: number }>();
  for (const r of rows) {
    const key = `${r.studentId}-${r.courseId}`;
    if (!grouped.has(key)) grouped.set(key, { studentId: r.studentId, courseId: r.courseId, present: 0, absent: 0, late: 0 });
    const g = grouped.get(key)!;
    if (r.status === "present") g.present = r.count;
    else if (r.status === "absent") g.absent = r.count;
    else if (r.status === "late") g.late = r.count;
  }

  const result = await Promise.all(Array.from(grouped.values()).map(async (g) => {
    const [student] = await db.select({ name: usersTable.name, rollNumber: usersTable.rollNumber }).from(usersTable).where(eq(usersTable.id, g.studentId)).limit(1);
    const [course] = await db.select({ name: coursesTable.name }).from(coursesTable).where(eq(coursesTable.id, g.courseId)).limit(1);
    const totalClasses = g.present + g.absent + g.late;
    const percentage = totalClasses > 0 ? Math.round((g.present / totalClasses) * 100) : 0;
    return { studentId: g.studentId, studentName: student?.name ?? "", rollNumber: student?.rollNumber ?? null, courseId: g.courseId, courseName: course?.name ?? "", totalClasses, present: g.present, absent: g.absent, late: g.late, percentage };
  }));
  res.json(result.filter(r => r.percentage < thresholdNum));
});

export default router;
