import { Router } from "express";
import { db, usersTable, departmentsTable, coursesTable, attendanceTable, noticesTable, leaveRequestsTable, timetableTable, enrollmentsTable, marksTable } from "@workspace/db";
import { eq, sql, and, inArray } from "drizzle-orm";
import { authenticate, requireRole } from "../middlewares/auth";

const router = Router();

router.get("/admin", authenticate, requireRole("admin"), async (req, res) => {
  const [[{ totalStudents }]] = await Promise.all([
    db.select({ totalStudents: sql<number>`count(*)::int` }).from(usersTable).where(eq(usersTable.role, "student")),
  ]);
  const [{ totalFaculty }] = await db.select({ totalFaculty: sql<number>`count(*)::int` }).from(usersTable).where(eq(usersTable.role, "faculty"));
  const [{ totalDepartments }] = await db.select({ totalDepartments: sql<number>`count(*)::int` }).from(departmentsTable);
  const [{ totalCourses }] = await db.select({ totalCourses: sql<number>`count(*)::int` }).from(coursesTable);
  const [{ pendingLeaves }] = await db.select({ pendingLeaves: sql<number>`count(*)::int` }).from(leaveRequestsTable).where(eq(leaveRequestsTable.status, "pending"));

  const attendanceRows = await db.select({ status: attendanceTable.status, count: sql<number>`count(*)::int` })
    .from(attendanceTable)
    .groupBy(attendanceTable.status);
  const total = attendanceRows.reduce((s, r) => s + r.count, 0);
  const present = attendanceRows.find(r => r.status === "present")?.count ?? 0;
  const avgAttendance = total > 0 ? Math.round((present / total) * 100) : 0;

  const recentNotices = await db.select().from(noticesTable).orderBy(sql`${noticesTable.createdAt} desc`).limit(5);
  const recentLeaves = await db.select().from(leaveRequestsTable).where(eq(leaveRequestsTable.status, "pending")).orderBy(sql`${leaveRequestsTable.createdAt} desc`).limit(5);

  const depts = await db.select().from(departmentsTable);
  const departmentStats = await Promise.all(depts.map(async (d) => {
    const [{ sc }] = await db.select({ sc: sql<number>`count(*)::int` }).from(usersTable).where(and(eq(usersTable.departmentId, d.id), eq(usersTable.role, "student")));
    const [{ fc }] = await db.select({ fc: sql<number>`count(*)::int` }).from(usersTable).where(and(eq(usersTable.departmentId, d.id), eq(usersTable.role, "faculty")));
    return { name: d.name, studentCount: sc, facultyCount: fc };
  }));

  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const attendanceByMonth = await db
    .select({
      yearMonth: sql<string>`substring(${attendanceTable.date}, 1, 7)`,
      status: attendanceTable.status,
      count: sql<number>`count(*)::int`,
    })
    .from(attendanceTable)
    .groupBy(sql`substring(${attendanceTable.date}, 1, 7)`, attendanceTable.status);

  const trendMap = new Map<string, { present: number; total: number }>();
  for (const row of attendanceByMonth) {
    const entry = trendMap.get(row.yearMonth) ?? { present: 0, total: 0 };
    entry.total += row.count;
    if (row.status === "present") entry.present += row.count;
    trendMap.set(row.yearMonth, entry);
  }
  const attendanceTrend = Array.from(trendMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([yearMonth, { present, total }]) => ({
      month: monthNames[parseInt(yearMonth.slice(5, 7), 10) - 1] ?? yearMonth,
      percentage: total > 0 ? Math.round((present / total) * 100) : 0,
    }));

  const noticesWithAuthor = await Promise.all(recentNotices.map(async (n) => {
    const [author] = await db.select({ name: usersTable.name }).from(usersTable).where(eq(usersTable.id, n.authorId)).limit(1);
    return {
      id: n.id, title: n.title, content: n.content, target: n.target,
      departmentId: n.departmentId ?? null, departmentName: null,
      authorId: n.authorId, authorName: author?.name ?? "Unknown",
      isPinned: n.isPinned, createdAt: n.createdAt.toISOString(), updatedAt: n.updatedAt.toISOString(),
    };
  }));

  const leavesWithUser = await Promise.all(recentLeaves.map(async (l) => {
    const [user] = await db.select({ name: usersTable.name, role: usersTable.role }).from(usersTable).where(eq(usersTable.id, l.userId)).limit(1);
    return {
      id: l.id, userId: l.userId, userName: user?.name ?? "Unknown", userRole: user?.role ?? "student",
      type: l.type, fromDate: l.fromDate, toDate: l.toDate, reason: l.reason,
      status: l.status, adminRemark: l.adminRemark ?? null,
      reviewedBy: l.reviewedBy ?? null, reviewedByName: null,
      createdAt: l.createdAt.toISOString(),
    };
  }));

  res.json({
    totalStudents, totalFaculty, totalDepartments, totalCourses, pendingLeaves, avgAttendance,
    recentNotices: noticesWithAuthor,
    recentLeaves: leavesWithUser,
    departmentStats,
    attendanceTrend,
  });
});

router.get("/faculty", authenticate, requireRole("faculty"), async (req, res) => {
  const userId = req.user!.userId;
  const myCourses = await db.select().from(coursesTable).where(eq(coursesTable.facultyId, userId));
  const courseIds = myCourses.map(c => c.id);

  let totalStudents = 0;
  if (courseIds.length > 0) {
    const enrollments = await db.select({ courseId: enrollmentsTable.courseId, studentId: enrollmentsTable.studentId })
      .from(enrollmentsTable)
      .where(inArray(enrollmentsTable.courseId, courseIds));
    const unique = new Set(enrollments.map(e => e.studentId));
    totalStudents = unique.size;
  }

  const [{ pendingLeaves }] = await db.select({ pendingLeaves: sql<number>`count(*)::int` })
    .from(leaveRequestsTable)
    .where(and(eq(leaveRequestsTable.userId, userId), eq(leaveRequestsTable.status, "pending")));

  let avgAttendance = 0;
  if (courseIds.length > 0) {
    const rows = await db.select({ status: attendanceTable.status, count: sql<number>`count(*)::int` })
      .from(attendanceTable)
      .where(inArray(attendanceTable.courseId, courseIds))
      .groupBy(attendanceTable.status);
    const total = rows.reduce((s, r) => s + r.count, 0);
    const present = rows.find(r => r.status === "present")?.count ?? 0;
    avgAttendance = total > 0 ? Math.round((present / total) * 100) : 0;
  }

  const recentNotices = await db.select().from(noticesTable).orderBy(sql`${noticesTable.createdAt} desc`).limit(5);
  const noticesWithAuthor = await Promise.all(recentNotices.map(async (n) => {
    const [author] = await db.select({ name: usersTable.name }).from(usersTable).where(eq(usersTable.id, n.authorId)).limit(1);
    return { id: n.id, title: n.title, content: n.content, target: n.target, departmentId: n.departmentId ?? null, departmentName: null, authorId: n.authorId, authorName: author?.name ?? "Unknown", isPinned: n.isPinned, createdAt: n.createdAt.toISOString(), updatedAt: n.updatedAt.toISOString() };
  }));

  const attendanceBySubject = await Promise.all(myCourses.map(async (c) => {
    const rows = await db.select({ status: attendanceTable.status, count: sql<number>`count(*)::int` })
      .from(attendanceTable).where(eq(attendanceTable.courseId, c.id)).groupBy(attendanceTable.status);
    const total = rows.reduce((s, r) => s + r.count, 0);
    const present = rows.find(r => r.status === "present")?.count ?? 0;
    return { courseName: c.name, percentage: total > 0 ? Math.round((present / total) * 100) : 0 };
  }));

  const upcomingClasses = await db.select().from(timetableTable).where(eq(timetableTable.facultyId, userId)).limit(5);
  const upcomingWithMeta = await Promise.all(upcomingClasses.map(async (t) => {
    const [course] = await db.select({ name: coursesTable.name, code: coursesTable.code, departmentId: coursesTable.departmentId }).from(coursesTable).where(eq(coursesTable.id, t.courseId)).limit(1);
    const [faculty] = await db.select({ name: usersTable.name }).from(usersTable).where(eq(usersTable.id, t.facultyId)).limit(1);
    return { id: t.id, courseId: t.courseId, courseName: course?.name ?? "", courseCode: course?.code ?? "", facultyId: t.facultyId, facultyName: faculty?.name ?? "", departmentId: course?.departmentId ?? null, departmentName: null, dayOfWeek: t.dayOfWeek, startTime: t.startTime, endTime: t.endTime, room: t.room, createdAt: t.createdAt.toISOString() };
  }));

  res.json({ assignedCourses: myCourses.length, totalStudents, pendingLeaves, avgAttendance, recentNotices: noticesWithAuthor, attendanceBySubject, upcomingClasses: upcomingWithMeta });
});

router.get("/student", authenticate, requireRole("student"), async (req, res) => {
  const userId = req.user!.userId;
  const enrollments = await db.select().from(enrollmentsTable).where(eq(enrollmentsTable.studentId, userId));
  const courseIds = enrollments.map(e => e.courseId);

  let overallAttendance = 0;
  if (courseIds.length > 0) {
    const rows = await db.select({ status: attendanceTable.status, count: sql<number>`count(*)::int` })
      .from(attendanceTable)
      .where(and(eq(attendanceTable.studentId, userId), inArray(attendanceTable.courseId, courseIds)))
      .groupBy(attendanceTable.status);
    const total = rows.reduce((s, r) => s + r.count, 0);
    const present = rows.find(r => r.status === "present")?.count ?? 0;
    overallAttendance = total > 0 ? Math.round((present / total) * 100) : 0;
  }

  const recentNotices = await db.select().from(noticesTable).orderBy(sql`${noticesTable.createdAt} desc`).limit(5);
  const noticesWithAuthor = await Promise.all(recentNotices.map(async (n) => {
    const [author] = await db.select({ name: usersTable.name }).from(usersTable).where(eq(usersTable.id, n.authorId)).limit(1);
    return { id: n.id, title: n.title, content: n.content, target: n.target, departmentId: n.departmentId ?? null, departmentName: null, authorId: n.authorId, authorName: author?.name ?? "Unknown", isPinned: n.isPinned, createdAt: n.createdAt.toISOString(), updatedAt: n.updatedAt.toISOString() };
  }));

  const attendanceBySubject = await Promise.all(courseIds.map(async (cid) => {
    const [course] = await db.select({ name: coursesTable.name }).from(coursesTable).where(eq(coursesTable.id, cid)).limit(1);
    const rows = await db.select({ status: attendanceTable.status, count: sql<number>`count(*)::int` })
      .from(attendanceTable).where(and(eq(attendanceTable.studentId, userId), eq(attendanceTable.courseId, cid))).groupBy(attendanceTable.status);
    const total = rows.reduce((s, r) => s + r.count, 0);
    const present = rows.find(r => r.status === "present")?.count ?? 0;
    return { courseName: course?.name ?? "", percentage: total > 0 ? Math.round((present / total) * 100) : 0 };
  }));

  const recentMarks = await db.select().from(marksTable).where(eq(marksTable.studentId, userId)).orderBy(sql`${marksTable.createdAt} desc`).limit(5);
  const recentMarksWithMeta = await Promise.all(recentMarks.map(async (m) => {
    const [student] = await db.select({ name: usersTable.name }).from(usersTable).where(eq(usersTable.id, m.studentId)).limit(1);
    const [course] = await db.select({ name: coursesTable.name }).from(coursesTable).where(eq(coursesTable.id, m.courseId)).limit(1);
    return { id: m.id, studentId: m.studentId, studentName: student?.name ?? "", courseId: m.courseId, courseName: course?.name ?? "", examType: m.examType, marksObtained: m.marksObtained, maxMarks: m.maxMarks, grade: m.grade ?? null, remarks: m.remarks ?? null, createdAt: m.createdAt.toISOString() };
  }));

  const allMarks = await db.select().from(marksTable).where(eq(marksTable.studentId, userId));
  const cgpa = allMarks.length > 0 ? parseFloat((allMarks.reduce((s, m) => s + (m.marksObtained / m.maxMarks) * 10, 0) / allMarks.length).toFixed(2)) : 0;

  res.json({ enrolledCourses: enrollments.length, overallAttendance, cgpa, recentNotices: noticesWithAuthor, attendanceBySubject, recentMarks: recentMarksWithMeta });
});

export default router;
