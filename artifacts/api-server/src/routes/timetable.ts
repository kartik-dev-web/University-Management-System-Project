import { Router } from "express";
import { z } from "zod/v4";
import { TimetableModel, CourseModel, UserModel, DepartmentModel, type Timetable } from "@workspace/db";
import { authenticate, requireRole } from "../middlewares/auth";
import { validateBody } from "../middlewares/validate";
import { lookup, nameOf } from "../lib/lookup";

const router = Router();

const timetableSchema = z.object({
  courseId: z.number().int(),
  facultyId: z.number().int(),
  dayOfWeek: z.enum(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]),
  startTime: z.string().min(1),
  endTime: z.string().min(1),
  room: z.string().min(1),
});

async function checkConflict(params: { dayOfWeek: Timetable["dayOfWeek"]; startTime: string; endTime: string; facultyId: number; room: string; excludeId?: number }) {
  const rows = await TimetableModel.find({ dayOfWeek: params.dayOfWeek }).lean();
  for (const row of rows) {
    if (params.excludeId !== undefined && row.id === params.excludeId) continue;
    const overlaps = params.startTime < row.endTime && row.startTime < params.endTime;
    if (!overlaps) continue;
    if (row.facultyId === params.facultyId) return { conflictType: "faculty" as const, entry: row };
    if (row.room === params.room) return { conflictType: "room" as const, entry: row };
  }
  return null;
}

async function formatEntries(entries: Timetable[]) {
  const [courses, faculty] = await Promise.all([
    lookup(CourseModel, entries.map(t => t.courseId), ["name", "code", "departmentId"]),
    lookup(UserModel, entries.map(t => t.facultyId), ["name"]),
  ]);
  const depts = await lookup(DepartmentModel, [...courses.values()].map(c => c.departmentId), ["name"]);
  return entries.map(t => {
    const course = courses.get(t.courseId);
    return {
      id: t.id, courseId: t.courseId, courseName: course?.name ?? "", courseCode: course?.code ?? "",
      facultyId: t.facultyId, facultyName: faculty.get(t.facultyId)?.name ?? "",
      departmentId: course?.departmentId ?? null, departmentName: nameOf(depts, course?.departmentId),
      dayOfWeek: t.dayOfWeek, startTime: t.startTime, endTime: t.endTime, room: t.room,
      createdAt: t.createdAt.toISOString(),
    };
  });
}

router.get("/", authenticate, async (req, res) => {
  const { courseId, facultyId, dayOfWeek } = req.query as Record<string, string>;
  const filter: Record<string, unknown> = {};
  if (courseId) filter.courseId = parseInt(courseId, 10);
  if (facultyId) filter.facultyId = parseInt(facultyId, 10);
  if (dayOfWeek) filter.dayOfWeek = dayOfWeek;
  const rows = await TimetableModel.find(filter).sort({ dayOfWeek: 1, startTime: 1, id: 1 }).lean();
  res.json(await formatEntries(rows));
});

router.post("/", authenticate, requireRole("admin"), validateBody(timetableSchema), async (req, res) => {
  const { courseId, facultyId, dayOfWeek, startTime, endTime, room } = req.body;
  const conflict = await checkConflict({ dayOfWeek, startTime, endTime, facultyId, room });
  if (conflict) {
    res.status(409).json({
      error: conflict.conflictType === "faculty"
        ? "This faculty member is already scheduled at this time"
        : "This room is already booked at this time",
    });
    return;
  }
  const t = (await TimetableModel.create({ courseId, facultyId, dayOfWeek, startTime, endTime, room })).toObject();
  res.status(201).json((await formatEntries([t]))[0]);
});

router.patch("/:id", authenticate, requireRole("admin"), validateBody(timetableSchema.partial()), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const existing = await TimetableModel.findOne({ id }).lean();
  if (!existing) { res.status(404).json({ error: "Entry not found" }); return; }
  const { courseId, facultyId, dayOfWeek, startTime, endTime, room } = req.body;
  const conflict = await checkConflict({
    dayOfWeek: dayOfWeek ?? existing.dayOfWeek,
    startTime: startTime ?? existing.startTime,
    endTime: endTime ?? existing.endTime,
    facultyId: facultyId ?? existing.facultyId,
    room: room ?? existing.room,
    excludeId: id,
  });
  if (conflict) {
    res.status(409).json({
      error: conflict.conflictType === "faculty"
        ? "This faculty member is already scheduled at this time"
        : "This room is already booked at this time",
    });
    return;
  }
  const update: Record<string, unknown> = {};
  if (courseId !== undefined) update.courseId = courseId;
  if (facultyId !== undefined) update.facultyId = facultyId;
  if (dayOfWeek !== undefined) update.dayOfWeek = dayOfWeek;
  if (startTime !== undefined) update.startTime = startTime;
  if (endTime !== undefined) update.endTime = endTime;
  if (room !== undefined) update.room = room;
  const t = await TimetableModel.findOneAndUpdate({ id }, { $set: update }, { returnDocument: "after", runValidators: true }).lean();
  if (!t) { res.status(404).json({ error: "Entry not found" }); return; }
  res.json((await formatEntries([t]))[0]);
});

router.delete("/:id", authenticate, requireRole("admin"), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  await TimetableModel.deleteOne({ id });
  res.json({ message: "Timetable entry deleted" });
});

export default router;
