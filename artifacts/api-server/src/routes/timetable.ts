import { Router } from "express";
import { db, timetableTable, coursesTable, usersTable, departmentsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { authenticate, requireRole } from "../middlewares/auth";

const router = Router();

async function formatEntry(t: typeof timetableTable.$inferSelect) {
  const [course] = await db.select({ name: coursesTable.name, code: coursesTable.code, departmentId: coursesTable.departmentId }).from(coursesTable).where(eq(coursesTable.id, t.courseId)).limit(1);
  const [faculty] = await db.select({ name: usersTable.name }).from(usersTable).where(eq(usersTable.id, t.facultyId)).limit(1);
  let departmentName: string | null = null;
  if (course?.departmentId) {
    const [d] = await db.select({ name: departmentsTable.name }).from(departmentsTable).where(eq(departmentsTable.id, course.departmentId)).limit(1);
    departmentName = d?.name ?? null;
  }
  return { id: t.id, courseId: t.courseId, courseName: course?.name ?? "", courseCode: course?.code ?? "", facultyId: t.facultyId, facultyName: faculty?.name ?? "", departmentId: course?.departmentId ?? null, departmentName, dayOfWeek: t.dayOfWeek, startTime: t.startTime, endTime: t.endTime, room: t.room, createdAt: t.createdAt.toISOString() };
}

router.get("/", authenticate, async (req, res) => {
  const { departmentId, courseId, facultyId, dayOfWeek } = req.query as Record<string, string>;
  const conditions = [];
  if (courseId) conditions.push(eq(timetableTable.courseId, parseInt(courseId, 10)));
  if (facultyId) conditions.push(eq(timetableTable.facultyId, parseInt(facultyId, 10)));
  if (dayOfWeek) conditions.push(eq(timetableTable.dayOfWeek, dayOfWeek));
  const rows = await db.select().from(timetableTable).where(conditions.length > 0 ? and(...conditions) : undefined).orderBy(timetableTable.dayOfWeek, timetableTable.startTime);
  res.json(await Promise.all(rows.map(formatEntry)));
});

router.post("/", authenticate, requireRole("admin"), async (req, res) => {
  const { courseId, facultyId, dayOfWeek, startTime, endTime, room } = req.body;
  if (!courseId || !facultyId || !dayOfWeek || !startTime || !endTime || !room) { res.status(400).json({ error: "all fields required" }); return; }
  const [t] = await db.insert(timetableTable).values({ courseId, facultyId, dayOfWeek, startTime, endTime, room }).returning();
  res.status(201).json(await formatEntry(t));
});

router.patch("/:id", authenticate, requireRole("admin"), async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { courseId, facultyId, dayOfWeek, startTime, endTime, room } = req.body;
  const update: Record<string, unknown> = {};
  if (courseId !== undefined) update.courseId = courseId;
  if (facultyId !== undefined) update.facultyId = facultyId;
  if (dayOfWeek !== undefined) update.dayOfWeek = dayOfWeek;
  if (startTime !== undefined) update.startTime = startTime;
  if (endTime !== undefined) update.endTime = endTime;
  if (room !== undefined) update.room = room;
  const [t] = await db.update(timetableTable).set(update).where(eq(timetableTable.id, id)).returning();
  if (!t) { res.status(404).json({ error: "Entry not found" }); return; }
  res.json(await formatEntry(t));
});

router.delete("/:id", authenticate, requireRole("admin"), async (req, res) => {
  const id = parseInt(req.params.id, 10);
  await db.delete(timetableTable).where(eq(timetableTable.id, id));
  res.json({ message: "Timetable entry deleted" });
});

export default router;
