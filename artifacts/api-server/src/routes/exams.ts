import { Router } from "express";
import { z } from "zod/v4";
import { ExamModel, ExamSeatingModel, CourseModel, SemesterModel, UserModel, EnrollmentModel, DepartmentModel, nextIds, type Exam, type ExamSeating } from "@workspace/db";
import { authenticate, requireRole } from "../middlewares/auth";
import { validateBody } from "../middlewares/validate";
import { logAudit } from "../lib/audit";
import { lookup, nameOf } from "../lib/lookup";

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

async function formatExams(exams: Exam[]) {
  const [courses, semesters] = await Promise.all([
    lookup(CourseModel, exams.map(e => e.courseId), ["name", "code"]),
    lookup(SemesterModel, exams.map(e => e.semesterId), ["name"]),
  ]);
  return exams.map(e => ({
    id: e.id, courseId: e.courseId, courseName: courses.get(e.courseId)?.name ?? "", courseCode: courses.get(e.courseId)?.code ?? "",
    semesterId: e.semesterId ?? null, semesterName: nameOf(semesters, e.semesterId),
    examType: e.examType, examDate: e.examDate, startTime: e.startTime, endTime: e.endTime, room: e.room,
    maxMarks: e.maxMarks, createdAt: e.createdAt.toISOString(),
  }));
}

// Only a double-booked course is a real conflict: multiple different courses'
// exams deliberately sharing one room/date/time is how a shared exam hall
// works, and is exactly what seat interleaving (see /:id/seating) is for.
async function checkConflict(params: { examDate: string; startTime: string; endTime: string; courseId: number; excludeId?: number }) {
  const rows = await ExamModel.find({ examDate: params.examDate, courseId: params.courseId }).lean();
  for (const row of rows) {
    if (params.excludeId !== undefined && row.id === params.excludeId) continue;
    const overlaps = params.startTime < row.endTime && row.startTime < params.endTime;
    if (overlaps) return row;
  }
  return null;
}

router.get("/", authenticate, async (req, res) => {
  const { courseId, semesterId } = req.query as Record<string, string>;
  const filter: Record<string, unknown> = {};
  if (courseId) filter.courseId = parseInt(courseId, 10);
  if (semesterId) filter.semesterId = parseInt(semesterId, 10);
  const rows = await ExamModel.find(filter).sort({ examDate: 1, startTime: 1, id: 1 }).lean();
  res.json(await formatExams(rows));
});

router.post("/", authenticate, requireRole("admin"), validateBody(examSchema), async (req, res) => {
  const { courseId, semesterId, examType, examDate, startTime, endTime, room, maxMarks } = req.body;
  const conflict = await checkConflict({ examDate, startTime, endTime, courseId });
  if (conflict) {
    res.status(409).json({ error: "This course already has an exam scheduled at an overlapping time" });
    return;
  }
  const e = (await ExamModel.create({ courseId, semesterId: semesterId ?? null, examType, examDate, startTime, endTime, room, maxMarks: maxMarks ?? 100 })).toObject();
  await logAudit(req, "exam.create", "exam", e.id, { courseId, examType, examDate });
  res.status(201).json((await formatExams([e]))[0]);
});

router.get("/hall-ticket", authenticate, async (req, res) => {
  const { semesterId } = req.query as Record<string, string>;
  const requestedStudentId = req.query.studentId ? parseInt(req.query.studentId as string, 10) : undefined;

  if (requestedStudentId !== undefined && requestedStudentId !== req.user!.userId && req.user!.role !== "admin") {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  const studentId = requestedStudentId ?? req.user!.userId;

  const student = await UserModel.findOne({ id: studentId }).lean();
  if (!student) { res.status(404).json({ error: "Student not found" }); return; }

  const [enrollments, dept] = await Promise.all([
    EnrollmentModel.find({ studentId }, "courseId").lean(),
    student.departmentId ? DepartmentModel.findOne({ id: student.departmentId }, "name").lean() : null,
  ]);
  const courseIds = enrollments.map(e => e.courseId);
  const departmentName = dept?.name ?? null;

  if (courseIds.length === 0) {
    res.json({ studentId: student.id, studentName: student.name, rollNumber: student.rollNumber ?? null, departmentName, entries: [] });
    return;
  }

  const examFilter: Record<string, unknown> = { courseId: { $in: courseIds } };
  if (semesterId) examFilter.semesterId = parseInt(semesterId, 10);
  const exams = await ExamModel.find(examFilter).sort({ examDate: 1, startTime: 1, id: 1 }).lean();

  const [courses, seats] = await Promise.all([
    lookup(CourseModel, exams.map(e => e.courseId), ["name", "code"]),
    ExamSeatingModel.find({ examId: { $in: exams.map(e => e.id) }, studentId }).lean(),
  ]);
  const seatByExam = new Map(seats.map(s => [s.examId, s]));

  const entries = exams.map(e => {
    const course = courses.get(e.courseId);
    const seat = seatByExam.get(e.id);
    return {
      examId: e.id, courseName: course?.name ?? "", courseCode: course?.code ?? "",
      examType: e.examType, examDate: e.examDate, startTime: e.startTime, endTime: e.endTime,
      room: seat?.room ?? e.room, seatNumber: seat?.seatNumber ?? null,
    };
  });

  res.json({ studentId: student.id, studentName: student.name, rollNumber: student.rollNumber ?? null, departmentName, entries });
});

router.get("/:id", authenticate, async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const e = await ExamModel.findOne({ id }).lean();
  if (!e) { res.status(404).json({ error: "Exam not found" }); return; }
  res.json((await formatExams([e]))[0]);
});

router.patch("/:id", authenticate, requireRole("admin"), validateBody(examSchema.partial()), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const existing = await ExamModel.findOne({ id }).lean();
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
  const e = await ExamModel.findOneAndUpdate({ id }, { $set: update }, { returnDocument: "after", runValidators: true }).lean();
  if (!e) { res.status(404).json({ error: "Exam not found" }); return; }
  await logAudit(req, "exam.update", "exam", e.id, { fields: Object.keys(update) });
  res.json((await formatExams([e]))[0]);
});

router.delete("/:id", authenticate, requireRole("admin"), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  await ExamSeatingModel.deleteMany({ examId: id });
  await ExamModel.deleteOne({ id });
  await logAudit(req, "exam.delete", "exam", id);
  res.json({ message: "Exam deleted" });
});

async function formatSeatings(seats: ExamSeating[]) {
  const [students, exams] = await Promise.all([
    lookup(UserModel, seats.map(s => s.studentId), ["name", "rollNumber"]),
    lookup(ExamModel, seats.map(s => s.examId), ["courseId"]),
  ]);
  const courses = await lookup(CourseModel, [...exams.values()].map(e => e.courseId), ["name"]);
  return seats.map(s => {
    const student = students.get(s.studentId);
    const exam = exams.get(s.examId);
    return {
      id: s.id, examId: s.examId, studentId: s.studentId, studentName: student?.name ?? "",
      rollNumber: student?.rollNumber ?? null, courseName: exam ? (courses.get(exam.courseId)?.name ?? "") : "",
      room: s.room, seatNumber: s.seatNumber, createdAt: s.createdAt.toISOString(),
    };
  });
}

router.get("/:id/seating", authenticate, async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const rows = await ExamSeatingModel.find({ examId: id }).sort({ seatNumber: 1, id: 1 }).lean();
  res.json(await formatSeatings(rows));
});

// Interleaves students from concurrent exams (same room+date+time, different
// courses) so adjacent seats belong to different courses where possible.
router.post("/:id/seating", authenticate, requireRole("admin"), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const exam = await ExamModel.findOne({ id }).lean();
  if (!exam) { res.status(404).json({ error: "Exam not found" }); return; }

  const concurrentExams = await ExamModel.find({
    examDate: exam.examDate,
    startTime: exam.startTime,
    room: exam.room,
  }).sort({ id: 1 }).lean();

  const perExamStudents = await Promise.all(concurrentExams.map(async (e) => {
    const enrollments = await EnrollmentModel.find({ courseId: e.courseId }, "studentId").sort({ id: 1 }).lean();
    return { examId: e.id, studentIds: enrollments.map(en => en.studentId) };
  }));

  const examIds = concurrentExams.map(e => e.id);
  await ExamSeatingModel.deleteMany({ examId: { $in: examIds } });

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
    const ids = await nextIds("exam_seating", seatRows.length);
    await ExamSeatingModel.insertMany(seatRows.map((row, i) => ({ ...row, id: ids[i] })));
  }
  await logAudit(req, "exam.seating.generate", "exam", id, { seatCount: seatRows.length, concurrentExamCount: concurrentExams.length });

  const rows = await ExamSeatingModel.find({ examId: { $in: examIds } }).sort({ seatNumber: 1, id: 1 }).lean();
  res.status(201).json(await formatSeatings(rows));
});

export default router;
