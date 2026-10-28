import { Router } from "express";
import { z } from "zod/v4";
import { CourseModel, DepartmentModel, SemesterModel, UserModel, EnrollmentModel, nextId, type Course } from "@workspace/db";
import { authenticate, requireRole } from "../middlewares/auth";
import { validateBody } from "../middlewares/validate";
import { lookup, nameOf, containsRegex, countBy } from "../lib/lookup";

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

async function formatCourses(courses: Course[]) {
  const [depts, sems, faculty, studentCounts] = await Promise.all([
    lookup(DepartmentModel, courses.map(c => c.departmentId), ["name"]),
    lookup(SemesterModel, courses.map(c => c.semesterId), ["name"]),
    lookup(UserModel, courses.map(c => c.facultyId), ["name"]),
    countBy(EnrollmentModel, "courseId", courses.map(c => c.id)),
  ]);
  return courses.map(c => ({
    id: c.id, name: c.name, code: c.code, credits: c.credits,
    departmentId: c.departmentId ?? null, departmentName: nameOf(depts, c.departmentId),
    semesterId: c.semesterId ?? null, semesterName: nameOf(sems, c.semesterId),
    facultyId: c.facultyId ?? null, facultyName: nameOf(faculty, c.facultyId),
    description: c.description ?? null, studentCount: studentCounts.get(c.id) ?? 0,
    createdAt: c.createdAt.toISOString(),
  }));
}

router.get("/", authenticate, async (req, res) => {
  const { departmentId, semesterId, search } = req.query as Record<string, string>;
  const filter: Record<string, unknown> = {};
  if (departmentId) filter.departmentId = parseInt(departmentId, 10);
  if (semesterId) filter.semesterId = parseInt(semesterId, 10);
  if (search) filter.name = containsRegex(search);
  const rows = await CourseModel.find(filter).sort({ name: 1 }).collation({ locale: "en" }).lean();
  res.json(await formatCourses(rows));
});

router.post("/", authenticate, requireRole("admin"), validateBody(courseSchema), async (req, res) => {
  const { name, code, credits, departmentId, semesterId, facultyId, description } = req.body;
  const c = (await CourseModel.create({ name, code, credits, departmentId: departmentId ?? null, semesterId: semesterId ?? null, facultyId: facultyId ?? null, description })).toObject();
  res.status(201).json((await formatCourses([c]))[0]);
});

router.get("/my", authenticate, async (req, res) => {
  const userId = req.user!.userId;
  const role = req.user!.role;
  let rows;
  if (role === "faculty") {
    rows = await CourseModel.find({ facultyId: userId }).sort({ id: 1 }).lean();
  } else {
    const enrollments = await EnrollmentModel.find({ studentId: userId }, "courseId").lean();
    rows = await CourseModel.find({ id: { $in: enrollments.map(e => e.courseId) } }).sort({ id: 1 }).lean();
  }
  res.json(await formatCourses(rows));
});

router.get("/:id", authenticate, async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const c = await CourseModel.findOne({ id }).lean();
  if (!c) { res.status(404).json({ error: "Course not found" }); return; }
  res.json((await formatCourses([c]))[0]);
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
  const c = await CourseModel.findOneAndUpdate({ id }, { $set: update }, { returnDocument: "after", runValidators: true }).lean();
  if (!c) { res.status(404).json({ error: "Course not found" }); return; }
  res.json((await formatCourses([c]))[0]);
});

router.delete("/:id", authenticate, requireRole("admin"), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  await CourseModel.deleteOne({ id });
  res.json({ message: "Course deleted" });
});

router.get("/:id/students", authenticate, requireRole("admin", "faculty"), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const enrollments = await EnrollmentModel.find({ courseId: id }, "studentId").lean();
  const ids = enrollments.map(e => e.studentId);
  if (ids.length === 0) { res.json([]); return; }
  const rows = await UserModel.find({ id: { $in: ids } }).sort({ id: 1 }).lean();
  res.json(rows.map(u => ({ id: u.id, name: u.name, email: u.email, role: u.role, phone: u.phone ?? null, avatar: u.avatar ?? null, departmentId: u.departmentId ?? null, departmentName: null, rollNumber: u.rollNumber ?? null, employeeId: u.employeeId ?? null, semesterId: u.semesterId ?? null, semesterName: null, isActive: u.isActive, createdAt: u.createdAt.toISOString() })));
});

router.post("/:id/enroll", authenticate, requireRole("admin"), validateBody(enrollSchema), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const { studentId } = req.body;
  // Enrolling twice is a no-op, so upsert rather than insert; a concurrent
  // duplicate losing the race on the unique index is the same outcome.
  await EnrollmentModel.updateOne(
    { courseId: id, studentId },
    { $setOnInsert: { id: await nextId("enrollments") } },
    { upsert: true },
  ).catch((err) => { if (err?.code !== 11000) throw err; });
  res.status(201).json({ message: "Student enrolled" });
});

export default router;
