import { Router } from "express";
import { z } from "zod/v4";
import { AttendanceModel, UserModel, CourseModel, nextIds, type Attendance } from "@workspace/db";
import { authenticate, requireRole } from "../middlewares/auth";
import { validateBody } from "../middlewares/validate";
import { logAudit } from "../lib/audit";
import { lookup, escapeRegex } from "../lib/lookup";

const router = Router();

const markAttendanceSchema = z.object({
  courseId: z.number().int(),
  date: z.string().min(1),
  records: z.array(z.object({
    studentId: z.number().int(),
    status: z.enum(["present", "absent", "late"]),
  })).min(1),
});

async function formatAttendance(rows: Attendance[]) {
  const [students, courses, markers] = await Promise.all([
    lookup(UserModel, rows.map(a => a.studentId), ["name"]),
    lookup(CourseModel, rows.map(a => a.courseId), ["name"]),
    lookup(UserModel, rows.map(a => a.markedBy), ["name"]),
  ]);
  return rows.map(a => ({
    id: a.id, studentId: a.studentId, studentName: students.get(a.studentId)?.name ?? "",
    courseId: a.courseId, courseName: courses.get(a.courseId)?.name ?? "",
    date: a.date, status: a.status, markedBy: a.markedBy ?? null,
    markedByName: a.markedBy != null ? (markers.get(a.markedBy)?.name ?? null) : null,
    createdAt: a.createdAt.toISOString(),
  }));
}

// Per student+course tallies of present/absent/late, shared by /summary and /defaulters.
async function summarize(filter: Record<string, unknown>) {
  const rows = await AttendanceModel.aggregate<{ _id: { studentId: number; courseId: number; status: string }; count: number }>([
    { $match: filter },
    { $group: { _id: { studentId: "$studentId", courseId: "$courseId", status: "$status" }, count: { $sum: 1 } } },
  ]);

  const grouped = new Map<string, { studentId: number; courseId: number; present: number; absent: number; late: number }>();
  for (const { _id: r, count } of rows) {
    const key = `${r.studentId}-${r.courseId}`;
    if (!grouped.has(key)) grouped.set(key, { studentId: r.studentId, courseId: r.courseId, present: 0, absent: 0, late: 0 });
    const g = grouped.get(key)!;
    if (r.status === "present") g.present = count;
    else if (r.status === "absent") g.absent = count;
    else if (r.status === "late") g.late = count;
  }

  const groups = Array.from(grouped.values()).sort((a, b) => a.studentId - b.studentId || a.courseId - b.courseId);
  const [students, courses] = await Promise.all([
    lookup(UserModel, groups.map(g => g.studentId), ["name", "rollNumber"]),
    lookup(CourseModel, groups.map(g => g.courseId), ["name"]),
  ]);
  return groups.map(g => {
    const student = students.get(g.studentId);
    const totalClasses = g.present + g.absent + g.late;
    return {
      studentId: g.studentId, studentName: student?.name ?? "", rollNumber: student?.rollNumber ?? null,
      courseId: g.courseId, courseName: courses.get(g.courseId)?.name ?? "",
      totalClasses, present: g.present, absent: g.absent, late: g.late,
      percentage: totalClasses > 0 ? Math.round((g.present / totalClasses) * 100) : 0,
    };
  });
}

router.get("/", authenticate, async (req, res) => {
  const { courseId, studentId, date, month } = req.query as Record<string, string>;
  const filter: Record<string, unknown> = {};
  if (courseId) filter.courseId = parseInt(courseId, 10);
  if (studentId) filter.studentId = parseInt(studentId, 10);
  // `date` and `month` both constrain the same field, so they have to be ANDed explicitly.
  const dateConditions = [];
  if (date) dateConditions.push({ date });
  if (month) dateConditions.push({ date: new RegExp(`^${escapeRegex(month)}`) });
  if (dateConditions.length > 0) filter.$and = dateConditions;
  const rows = await AttendanceModel.find(filter).sort({ date: 1, id: 1 }).lean();
  res.json(await formatAttendance(rows));
});

router.post("/", authenticate, requireRole("admin", "faculty"), validateBody(markAttendanceSchema), async (req, res) => {
  const { courseId, date, records } = req.body as { courseId: number; date: string; records: Array<{ studentId: number; status: string }> };

  if (req.user!.role === "faculty") {
    const course = await CourseModel.findOne({ id: courseId }, "facultyId").lean();
    if (!course || course.facultyId !== req.user!.userId) {
      res.status(403).json({ error: "You can only mark attendance for your own courses" });
      return;
    }
  }

  const markedBy = req.user!.userId;

  // Re-marking a day updates the existing record, so each row is an upsert on
  // (student, course, date). Ids are reserved up front for the rows that turn out to be inserts.
  const ids = await nextIds("attendance", records.length);
  await AttendanceModel.bulkWrite(records.map((record, i) => ({
    updateOne: {
      filter: { studentId: record.studentId, courseId, date },
      update: { $set: { status: record.status, markedBy }, $setOnInsert: { id: ids[i] } },
      upsert: true,
    },
  })));
  await logAudit(req, "attendance.mark", "course", courseId, { date, recordCount: records.length });
  res.status(201).json({ message: "Attendance marked successfully" });
});

router.get("/summary", authenticate, async (req, res) => {
  const { courseId, studentId } = req.query as Record<string, string>;
  const filter: Record<string, unknown> = {};
  if (courseId) filter.courseId = parseInt(courseId, 10);
  if (studentId) filter.studentId = parseInt(studentId, 10);
  res.json(await summarize(filter));
});

router.get("/defaulters", authenticate, async (req, res) => {
  const { courseId, threshold = "75" } = req.query as Record<string, string>;
  const thresholdNum = parseInt(threshold, 10);
  const filter: Record<string, unknown> = {};
  if (courseId) filter.courseId = parseInt(courseId, 10);
  const result = await summarize(filter);
  res.json(result.filter(r => r.percentage < thresholdNum));
});

export default router;
