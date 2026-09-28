import { Router } from "express";
import { z } from "zod/v4";
import { db, revaluationRequestsTable, marksTable, coursesTable, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { authenticate, requireRole } from "../middlewares/auth";
import { validateBody } from "../middlewares/validate";
import { logAudit } from "../lib/audit";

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
  const [mark] = await db.select().from(marksTable).where(eq(marksTable.id, markId)).limit(1);
  if (!mark) return null;
  const [course] = await db.select().from(coursesTable).where(eq(coursesTable.id, mark.courseId)).limit(1);
  return { mark, course };
}

async function formatRevaluation(r: typeof revaluationRequestsTable.$inferSelect) {
  const [student] = await db.select({ name: usersTable.name }).from(usersTable).where(eq(usersTable.id, r.studentId)).limit(1);
  const [mark] = await db.select().from(marksTable).where(eq(marksTable.id, r.markId)).limit(1);
  const [course] = mark ? await db.select({ name: coursesTable.name }).from(coursesTable).where(eq(coursesTable.id, mark.courseId)).limit(1) : [null];
  let reviewedByName: string | null = null;
  if (r.reviewedBy) {
    const [reviewer] = await db.select({ name: usersTable.name }).from(usersTable).where(eq(usersTable.id, r.reviewedBy)).limit(1);
    reviewedByName = reviewer?.name ?? null;
  }
  return {
    id: r.id, markId: r.markId, studentId: r.studentId, studentName: student?.name ?? "",
    courseId: mark?.courseId ?? 0, courseName: course?.name ?? "", examType: mark?.examType ?? "",
    reason: r.reason, status: r.status, originalMarks: r.originalMarks, updatedMarks: r.updatedMarks ?? null,
    maxMarks: mark?.maxMarks ?? 0, adminRemark: r.adminRemark ?? null,
    reviewedBy: r.reviewedBy ?? null, reviewedByName, createdAt: r.createdAt.toISOString(),
  };
}

router.get("/", authenticate, async (req, res) => {
  const rows = await db.select().from(revaluationRequestsTable).orderBy(revaluationRequestsTable.createdAt);
  const formatted = await Promise.all(rows.map(formatRevaluation));

  if (req.user!.role === "admin") {
    res.json(formatted);
    return;
  }
  if (req.user!.role === "student") {
    res.json(formatted.filter(r => r.studentId === req.user!.userId));
    return;
  }
  // faculty: only requests for courses they teach
  const myCourses = await db.select({ id: coursesTable.id }).from(coursesTable).where(eq(coursesTable.facultyId, req.user!.userId));
  const myCourseIds = new Set(myCourses.map(c => c.id));
  res.json(formatted.filter(r => myCourseIds.has(r.courseId)));
});

router.post("/", authenticate, validateBody(createSchema), async (req, res) => {
  const { markId, reason } = req.body;
  const [mark] = await db.select().from(marksTable).where(eq(marksTable.id, markId)).limit(1);
  if (!mark) { res.status(404).json({ error: "Mark not found" }); return; }
  if (mark.studentId !== req.user!.userId) {
    res.status(403).json({ error: "You can only request revaluation of your own marks" });
    return;
  }
  const [r] = await db.insert(revaluationRequestsTable).values({
    markId, studentId: req.user!.userId, reason, status: "pending", originalMarks: mark.marksObtained,
  }).returning();
  await logAudit(req, "revaluation.create", "revaluation_request", r.id, { markId });
  res.status(201).json(await formatRevaluation(r));
});

router.get("/:id", authenticate, async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const [r] = await db.select().from(revaluationRequestsTable).where(eq(revaluationRequestsTable.id, id)).limit(1);
  if (!r) { res.status(404).json({ error: "Revaluation request not found" }); return; }

  if (req.user!.role === "admin") { res.json(await formatRevaluation(r)); return; }
  if (req.user!.role === "student") {
    if (r.studentId !== req.user!.userId) { res.status(403).json({ error: "Forbidden" }); return; }
    res.json(await formatRevaluation(r));
    return;
  }
  const info = await getMarkCourse(r.markId);
  if (!info?.course || info.course.facultyId !== req.user!.userId) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  res.json(await formatRevaluation(r));
});

router.patch("/:id", authenticate, requireRole("admin", "faculty"), validateBody(reviewSchema), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const [r] = await db.select().from(revaluationRequestsTable).where(eq(revaluationRequestsTable.id, id)).limit(1);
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
    await db.update(marksTable).set({ marksObtained: updatedMarks, grade: newGrade }).where(eq(marksTable.id, r.markId));
  }

  const [updated] = await db.update(revaluationRequestsTable).set(update).where(eq(revaluationRequestsTable.id, id)).returning();
  await logAudit(req, "revaluation.review", "revaluation_request", id, { status, updatedMarks });
  res.json(await formatRevaluation(updated));
});

export default router;
