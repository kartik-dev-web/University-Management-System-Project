import { Router } from "express";
import { z } from "zod/v4";
import { RevaluationRequestModel, MarkModel, CourseModel, UserModel, type RevaluationRequest } from "@workspace/db";
import { authenticate, requireRole } from "../middlewares/auth";
import { validateBody } from "../middlewares/validate";
import { logAudit } from "../lib/audit";
import { lookup, nameOf } from "../lib/lookup";

const router = Router();

const createSchema = z.object({
  markId: z.number().int(),
  reason: z.string().min(1),
});

const reviewSchema = z.object({
  status: z.enum(["pending", "approved", "rejected"]),
  updatedMarks: z.number().min(0).optional(),
  adminRemark: z.string().optional().nullable(),
});

function computeGrade(pct: number): string {
  if (pct >= 90) return "O";
  if (pct >= 80) return "A+";
  if (pct >= 70) return "A";
  if (pct >= 60) return "B+";
  if (pct >= 50) return "B";
  if (pct >= 40) return "C";
  return "F";
}

async function getMarkCourse(markId: number) {
  const mark = await MarkModel.findOne({ id: markId }).lean();
  if (!mark) return null;
  const course = await CourseModel.findOne({ id: mark.courseId }).lean();
  return { mark, course };
}

async function formatRevaluations(requests: RevaluationRequest[]) {
  const [students, marks, reviewers] = await Promise.all([
    lookup(UserModel, requests.map(r => r.studentId), ["name"]),
    lookup(MarkModel, requests.map(r => r.markId), ["courseId", "examType", "maxMarks"]),
    lookup(UserModel, requests.map(r => r.reviewedBy), ["name"]),
  ]);
  const courses = await lookup(CourseModel, [...marks.values()].map(m => m.courseId), ["name"]);
  return requests.map(r => {
    const mark = marks.get(r.markId);
    return {
      id: r.id, markId: r.markId, studentId: r.studentId, studentName: students.get(r.studentId)?.name ?? "",
      courseId: mark?.courseId ?? 0, courseName: mark ? (courses.get(mark.courseId)?.name ?? "") : "", examType: mark?.examType ?? "",
      reason: r.reason, status: r.status, originalMarks: r.originalMarks, updatedMarks: r.updatedMarks ?? null,
      maxMarks: mark?.maxMarks ?? 0, adminRemark: r.adminRemark ?? null,
      reviewedBy: r.reviewedBy ?? null, reviewedByName: nameOf(reviewers, r.reviewedBy), createdAt: r.createdAt.toISOString(),
    };
  });
}

router.get("/", authenticate, async (req, res) => {
  const filter: Record<string, unknown> = {};
  if (req.user!.role === "student") {
    filter.studentId = req.user!.userId;
  } else if (req.user!.role !== "admin") {
    // faculty: only requests for marks in courses they teach
    const myCourses = await CourseModel.find({ facultyId: req.user!.userId }, "id").lean();
    const marks = await MarkModel.find({ courseId: { $in: myCourses.map(c => c.id) } }, "id").lean();
    filter.markId = { $in: marks.map(m => m.id) };
  }
  const rows = await RevaluationRequestModel.find(filter).sort({ createdAt: 1, id: 1 }).lean();
  res.json(await formatRevaluations(rows));
});

router.post("/", authenticate, validateBody(createSchema), async (req, res) => {
  const { markId, reason } = req.body;
  const mark = await MarkModel.findOne({ id: markId }).lean();
  if (!mark) { res.status(404).json({ error: "Mark not found" }); return; }
  if (mark.studentId !== req.user!.userId) {
    res.status(403).json({ error: "You can only request revaluation of your own marks" });
    return;
  }
  const r = (await RevaluationRequestModel.create({
    markId, studentId: req.user!.userId, reason, status: "pending", originalMarks: mark.marksObtained,
  })).toObject();
  await logAudit(req, "revaluation.create", "revaluation_request", r.id, { markId });
  res.status(201).json((await formatRevaluations([r]))[0]);
});

router.get("/:id", authenticate, async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const r = await RevaluationRequestModel.findOne({ id }).lean();
  if (!r) { res.status(404).json({ error: "Revaluation request not found" }); return; }

  if (req.user!.role === "admin") { res.json((await formatRevaluations([r]))[0]); return; }
  if (req.user!.role === "student") {
    if (r.studentId !== req.user!.userId) { res.status(403).json({ error: "Forbidden" }); return; }
    res.json((await formatRevaluations([r]))[0]);
    return;
  }
  const info = await getMarkCourse(r.markId);
  if (!info?.course || info.course.facultyId !== req.user!.userId) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  res.json((await formatRevaluations([r]))[0]);
});

router.patch("/:id", authenticate, requireRole("admin", "faculty"), validateBody(reviewSchema), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const r = await RevaluationRequestModel.findOne({ id }).lean();
  if (!r) { res.status(404).json({ error: "Revaluation request not found" }); return; }

  const info = await getMarkCourse(r.markId);
  if (!info?.mark) { res.status(404).json({ error: "Associated mark not found" }); return; }
  if (req.user!.role === "faculty" && info.course?.facultyId !== req.user!.userId) {
    res.status(403).json({ error: "You can only review revaluations for your own courses" });
    return;
  }

  const { status, updatedMarks, adminRemark } = req.body;
  const update: Record<string, unknown> = { status, reviewedBy: req.user!.userId };
  if (adminRemark !== undefined) update.adminRemark = adminRemark;
  if (updatedMarks !== undefined) update.updatedMarks = updatedMarks;

  if (status === "approved" && updatedMarks !== undefined) {
    const newGrade = computeGrade((updatedMarks / info.mark.maxMarks) * 100);
    await MarkModel.updateOne({ id: r.markId }, { $set: { marksObtained: updatedMarks, grade: newGrade } });
  }

  const updated = await RevaluationRequestModel.findOneAndUpdate({ id }, { $set: update }, { returnDocument: "after", runValidators: true }).lean();
  await logAudit(req, "revaluation.review", "revaluation_request", id, { status, updatedMarks });
  res.json((await formatRevaluations([updated!]))[0]);
});

export default router;
