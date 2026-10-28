import { Router } from "express";
import { z } from "zod/v4";
import { MarkModel, UserModel, CourseModel, type Mark } from "@workspace/db";
import { authenticate, requireRole } from "../middlewares/auth";
import { validateBody } from "../middlewares/validate";
import { logAudit } from "../lib/audit";
import { lookup } from "../lib/lookup";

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

async function formatMarks(marks: Mark[]) {
  const [students, courses] = await Promise.all([
    lookup(UserModel, marks.map(m => m.studentId), ["name"]),
    lookup(CourseModel, marks.map(m => m.courseId), ["name"]),
  ]);
  return marks.map(m => ({
    id: m.id, studentId: m.studentId, studentName: students.get(m.studentId)?.name ?? "",
    courseId: m.courseId, courseName: courses.get(m.courseId)?.name ?? "",
    examType: m.examType, marksObtained: m.marksObtained, maxMarks: m.maxMarks,
    grade: m.grade ?? null, remarks: m.remarks ?? null, createdAt: m.createdAt.toISOString(),
  }));
}

router.get("/", authenticate, async (req, res) => {
  const { courseId, studentId, examType } = req.query as Record<string, string>;
  const filter: Record<string, unknown> = {};
  if (examType) filter.examType = examType;

  if (req.user!.role === "student") {
    filter.studentId = req.user!.userId;
    if (courseId) filter.courseId = parseInt(courseId, 10);
  } else if (req.user!.role === "faculty") {
    const myCourses = await CourseModel.find({ facultyId: req.user!.userId }, "id").lean();
    const myCourseIds = myCourses.map(c => c.id);
    if (courseId) {
      const requestedId = parseInt(courseId, 10);
      if (!myCourseIds.includes(requestedId)) { res.json([]); return; }
      filter.courseId = requestedId;
    } else {
      if (myCourseIds.length === 0) { res.json([]); return; }
      filter.courseId = { $in: myCourseIds };
    }
    if (studentId) filter.studentId = parseInt(studentId, 10);
  } else {
    if (courseId) filter.courseId = parseInt(courseId, 10);
    if (studentId) filter.studentId = parseInt(studentId, 10);
  }

  const rows = await MarkModel.find(filter).sort({ createdAt: 1, id: 1 }).lean();
  res.json(await formatMarks(rows));
});

router.post("/", authenticate, requireRole("admin", "faculty"), validateBody(createMarkSchema), async (req, res) => {
  const { studentId, courseId, examType, marksObtained, maxMarks, grade, remarks } = req.body;
  if (req.user!.role === "faculty") {
    const course = await CourseModel.findOne({ id: courseId }, "facultyId").lean();
    if (!course || course.facultyId !== req.user!.userId) {
      res.status(403).json({ error: "You can only enter marks for your own courses" });
      return;
    }
  }
  const computedGrade = grade ?? computeGrade((marksObtained / maxMarks) * 100);
  const m = (await MarkModel.create({ studentId, courseId, examType, marksObtained, maxMarks, grade: computedGrade, remarks })).toObject();
  await logAudit(req, "mark.create", "mark", m.id, { studentId, courseId, examType, marksObtained, maxMarks });
  res.status(201).json((await formatMarks([m]))[0]);
});

router.patch("/:id", authenticate, requireRole("admin", "faculty"), validateBody(updateMarkSchema), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const existing = await MarkModel.findOne({ id }).lean();
  if (!existing) { res.status(404).json({ error: "Mark not found" }); return; }
  if (req.user!.role === "faculty") {
    const course = await CourseModel.findOne({ id: existing.courseId }, "facultyId").lean();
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
  const m = await MarkModel.findOneAndUpdate({ id }, { $set: update }, { returnDocument: "after", runValidators: true }).lean();
  if (!m) { res.status(404).json({ error: "Mark not found" }); return; }
  await logAudit(req, "mark.update", "mark", m.id, { fields: Object.keys(update) });
  res.json((await formatMarks([m]))[0]);
});

router.get("/results", authenticate, async (req, res) => {
  const { studentId, semesterId } = req.query as Record<string, string>;
  const filter: Record<string, unknown> = {};
  if (req.user!.role === "student") {
    filter.studentId = req.user!.userId;
  } else if (studentId) {
    filter.studentId = parseInt(studentId, 10);
  }

  const rows = await MarkModel.find(filter).lean();
  const grouped = new Map<string, { studentId: number; courseId: number; marks: Mark[] }>();
  for (const r of rows) {
    const key = `${r.studentId}-${r.courseId}`;
    if (!grouped.has(key)) grouped.set(key, { studentId: r.studentId, courseId: r.courseId, marks: [] });
    grouped.get(key)!.marks.push(r);
  }

  const groups = Array.from(grouped.values());
  const [students, courses] = await Promise.all([
    lookup(UserModel, groups.map(g => g.studentId), ["name", "rollNumber"]),
    lookup(CourseModel, groups.map(g => g.courseId), ["name", "semesterId"]),
  ]);

  const result = groups.flatMap(g => {
    const student = students.get(g.studentId);
    const course = courses.get(g.courseId);
    if (semesterId && course?.semesterId !== parseInt(semesterId, 10)) return [];
    const totalMarks = g.marks.reduce((s, m) => s + m.marksObtained, 0);
    const maxTotalMarks = g.marks.reduce((s, m) => s + m.maxMarks, 0);
    const percentage = maxTotalMarks > 0 ? parseFloat(((totalMarks / maxTotalMarks) * 100).toFixed(2)) : 0;
    const grade = computeGrade(percentage);
    const cgpa = parseFloat((percentage / 10).toFixed(2));
    return [{ studentId: g.studentId, studentName: student?.name ?? "", rollNumber: student?.rollNumber ?? null, courseId: g.courseId, courseName: course?.name ?? "", totalMarks, maxTotalMarks, percentage, grade, cgpa }];
  });
  res.json(result);
});

export default router;
