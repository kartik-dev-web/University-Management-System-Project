import { Router } from "express";
import { z } from "zod/v4";
import { db, examsTable, examSeatingTable, coursesTable, semestersTable, usersTable, enrollmentsTable, departmentsTable } from "@workspace/db";
import { eq, and, inArray } from "drizzle-orm";
import { authenticate, requireRole } from "../middlewares/auth";
import { validateBody } from "../middlewares/validate";
import { logAudit } from "../lib/audit";

const router = Router();

const examSchema = z.object({
  courseId: z.number().int(),
  semesterId: z.number().int().optional().nullable(),
  examType: z.enum(["midterm", "internal", "assignment", "final"]),
  examDate: z.string().min(1),
  startTime: z.string().min(1),
  endTime: z.string().min(1),
  room: z.string().min(1),
  maxMarks: z.number().positive().optional(),
});

async function formatExam(e: typeof examsTable.$inferSelect) {
  const [course] = await db.select({ name: coursesTable.name, code: coursesTable.code }).from(coursesTable).where(eq(coursesTable.id, e.courseId)).limit(1);
  let semesterName: string | null = null;
  if (e.semesterId) {
    const [sem] = await db.select({ name: semestersTable.name }).from(semestersTable).where(eq(semestersTable.id, e.semesterId)).limit(1);
    semesterName = sem?.name ?? null;
  }
  return {
    id: e.id, courseId: e.courseId, courseName: course?.name ?? "", courseCode: course?.code ?? "",
    semesterId: e.semesterId ?? null, semesterName,
    examType: e.examType, examDate: e.examDate, startTime: e.startTime, endTime: e.endTime, room: e.room,
    maxMarks: e.maxMarks, createdAt: e.createdAt.toISOString(),
  };
}

// Only a double-booked course is a real conflict: multiple different courses'
// exams deliberately sharing one room/date/time is how a shared exam hall
// works, and is exactly what seat interleaving (see /:id/seating) is for.
async function checkConflict(params: { examDate: string; startTime: string; endTime: string; courseId: number; excludeId?: number }) {
  const rows = await db.select().from(examsTable).where(and(eq(examsTable.examDate, params.examDate), eq(examsTable.courseId, params.courseId)));
  for (const row of rows) {
    if (params.excludeId !== undefined && row.id === params.excludeId) continue;
    const overlaps = params.startTime < row.endTime && row.startTime < params.endTime;
    if (overlaps) return row;
  }
  return null;
}

router.get("/", authenticate, async (req, res) => {
  const { courseId, semesterId } = req.query as Record<string, string>;
  const conditions = [];
  if (courseId) conditions.push(eq(examsTable.courseId, parseInt(courseId, 10)));
  if (semesterId) conditions.push(eq(examsTable.semesterId, parseInt(semesterId, 10)));
  const rows = await db.select().from(examsTable).where(conditions.length > 0 ? and(...conditions) : undefined).orderBy(examsTable.examDate, examsTable.startTime);
  res.json(await Promise.all(rows.map(formatExam)));
});

router.post("/", authenticate, requireRole("admin"), validateBody(examSchema), async (req, res) => {
  const { courseId, semesterId, examType, examDate, startTime, endTime, room, maxMarks } = req.body;
  const conflict = await checkConflict({ examDate, startTime, endTime, courseId });
  if (conflict) {
    res.status(409).json({ error: "This course already has an exam scheduled at an overlapping time" });
    return;
  }
  const [e] = await db.insert(examsTable).values({ courseId, semesterId: semesterId ?? null, examType, examDate, startTime, endTime, room, maxMarks: maxMarks ?? 100 }).returning();
  await logAudit(req, "exam.create", "exam", e.id, { courseId, examType, examDate });
  res.status(201).json(await formatExam(e));
});

router.get("/hall-ticket", authenticate, async (req, res) => {
  const { semesterId } = req.query as Record<string, string>;
  const requestedStudentId = req.query.studentId ? parseInt(req.query.studentId as string, 10) : undefined;

  if (requestedStudentId !== undefined && requestedStudentId !== req.user!.userId && req.user!.role !== "admin") {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  const studentId = requestedStudentId ?? req.user!.userId;

  const [student] = await db.select().from(usersTable).where(eq(usersTable.id, studentId)).limit(1);
  if (!student) { res.status(404).json({ error: "Student not found" }); return; }

  const enrollments = await db.select({ courseId: enrollmentsTable.courseId }).from(enrollmentsTable).where(eq(enrollmentsTable.studentId, studentId));
  const courseIds = enrollments.map(e => e.courseId);

  let departmentName: string | null = null;
  if (student.departmentId) {
    const [dept] = await db.select({ name: departmentsTable.name }).from(departmentsTable).where(eq(departmentsTable.id, student.departmentId)).limit(1);
    departmentName = dept?.name ?? null;
  }

  if (courseIds.length === 0) {
    res.json({ studentId: student.id, studentName: student.name, rollNumber: student.rollNumber ?? null, departmentName, entries: [] });
    return;
  }

  const examConditions = [inArray(examsTable.courseId, courseIds)];
  if (semesterId) examConditions.push(eq(examsTable.semesterId, parseInt(semesterId, 10)));
  const exams = await db.select().from(examsTable).where(and(...examConditions)).orderBy(examsTable.examDate, examsTable.startTime);

  const entries = await Promise.all(exams.map(async (e) => {
    const [course] = await db.select({ name: coursesTable.name, code: coursesTable.code }).from(coursesTable).where(eq(coursesTable.id, e.courseId)).limit(1);
    const [seat] = await db.select().from(examSeatingTable).where(and(eq(examSeatingTable.examId, e.id), eq(examSeatingTable.studentId, studentId))).limit(1);
    return {
      examId: e.id, courseName: course?.name ?? "", courseCode: course?.code ?? "",
      examType: e.examType, examDate: e.examDate, startTime: e.startTime, endTime: e.endTime,
      room: seat?.room ?? e.room, seatNumber: seat?.seatNumber ?? null,
    };
  }));

  res.json({ studentId: student.id, studentName: student.name, rollNumber: student.rollNumber ?? null, departmentName, entries });
});

router.get("/:id", authenticate, async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const [e] = await db.select().from(examsTable).where(eq(examsTable.id, id)).limit(1);
  if (!e) { res.status(404).json({ error: "Exam not found" }); return; }
  res.json(await formatExam(e));
});

router.patch("/:id", authenticate, requireRole("admin"), validateBody(examSchema.partial()), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const [existing] = await db.select().from(examsTable).where(eq(examsTable.id, id)).limit(1);
  if (!existing) { res.status(404).json({ error: "Exam not found" }); return; }

  const { courseId, semesterId, examType, examDate, startTime, endTime, room, maxMarks } = req.body;
  const conflict = await checkConflict({
    examDate: examDate ?? existing.examDate,
    startTime: startTime ?? existing.startTime,
    endTime: endTime ?? existing.endTime,
    courseId: courseId ?? existing.courseId,
    excludeId: id,
  });
  if (conflict) {
    res.status(409).json({ error: "This course already has an exam scheduled at an overlapping time" });
    return;
  }

  const update: Record<string, unknown> = {};
  if (courseId !== undefined) update.courseId = courseId;
  if (semesterId !== undefined) update.semesterId = semesterId;
  if (examType !== undefined) update.examType = examType;
  if (examDate !== undefined) update.examDate = examDate;
  if (startTime !== undefined) update.startTime = startTime;
  if (endTime !== undefined) update.endTime = endTime;
  if (room !== undefined) update.room = room;
  if (maxMarks !== undefined) update.maxMarks = maxMarks;
  const [e] = await db.update(examsTable).set(update).where(eq(examsTable.id, id)).returning();
  await logAudit(req, "exam.update", "exam", e.id, { fields: Object.keys(update) });
  res.json(await formatExam(e));
});

router.delete("/:id", authenticate, requireRole("admin"), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  await db.delete(examSeatingTable).where(eq(examSeatingTable.examId, id));
  await db.delete(examsTable).where(eq(examsTable.id, id));
  await logAudit(req, "exam.delete", "exam", id);
  res.json({ message: "Exam deleted" });
});

async function formatSeating(s: typeof examSeatingTable.$inferSelect) {
  const [student] = await db.select({ name: usersTable.name, rollNumber: usersTable.rollNumber }).from(usersTable).where(eq(usersTable.id, s.studentId)).limit(1);
  const [exam] = await db.select({ courseId: examsTable.courseId }).from(examsTable).where(eq(examsTable.id, s.examId)).limit(1);
  let courseName = "";
  if (exam) {
    const [course] = await db.select({ name: coursesTable.name }).from(coursesTable).where(eq(coursesTable.id, exam.courseId)).limit(1);
    courseName = course?.name ?? "";
  }
  return {
    id: s.id, examId: s.examId, studentId: s.studentId, studentName: student?.name ?? "",
    rollNumber: student?.rollNumber ?? null, courseName, room: s.room, seatNumber: s.seatNumber,
    createdAt: s.createdAt.toISOString(),
  };
}

router.get("/:id/seating", authenticate, async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const rows = await db.select().from(examSeatingTable).where(eq(examSeatingTable.examId, id)).orderBy(examSeatingTable.seatNumber);
  res.json(await Promise.all(rows.map(formatSeating)));
});

// Interleaves students from concurrent exams (same room+date+time, different
// courses) so adjacent seats belong to different courses where possible.
router.post("/:id/seating", authenticate, requireRole("admin"), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const [exam] = await db.select().from(examsTable).where(eq(examsTable.id, id)).limit(1);
  if (!exam) { res.status(404).json({ error: "Exam not found" }); return; }

  const concurrentExams = await db.select().from(examsTable).where(and(
    eq(examsTable.examDate, exam.examDate),
    eq(examsTable.startTime, exam.startTime),
    eq(examsTable.room, exam.room),
  ));

  const perExamStudents = await Promise.all(concurrentExams.map(async (e) => {
    const enrollments = await db.select({ studentId: enrollmentsTable.studentId }).from(enrollmentsTable).where(eq(enrollmentsTable.courseId, e.courseId));
    return { examId: e.id, studentIds: enrollments.map(en => en.studentId) };
  }));

  const examIds = concurrentExams.map(e => e.id);
  await db.delete(examSeatingTable).where(inArray(examSeatingTable.examId, examIds));

  // Round-robin across courses so the same course doesn't fill consecutive seats.
  const queues = perExamStudents.map(p => ({ examId: p.examId, remaining: [...p.studentIds] }));
  const seatRows: { examId: number; studentId: number; room: string; seatNumber: number }[] = [];
  let seatNumber = 1;
  let anyRemaining = true;
  while (anyRemaining) {
    anyRemaining = false;
    for (const q of queues) {
      const studentId = q.remaining.shift();
      if (studentId === undefined) continue;
      anyRemaining = true;
      seatRows.push({ examId: q.examId, studentId, room: exam.room, seatNumber: seatNumber++ });
    }
  }

  if (seatRows.length > 0) {
    await db.insert(examSeatingTable).values(seatRows);
  }
  await logAudit(req, "exam.seating.generate", "exam", id, { seatCount: seatRows.length, concurrentExamCount: concurrentExams.length });

  const rows = await db.select().from(examSeatingTable).where(inArray(examSeatingTable.examId, examIds)).orderBy(examSeatingTable.seatNumber);
  res.status(201).json(await Promise.all(rows.map(formatSeating)));
});

export default router;
