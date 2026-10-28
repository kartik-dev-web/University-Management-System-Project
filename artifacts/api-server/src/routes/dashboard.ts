import { Router } from "express";
import { UserModel, DepartmentModel, CourseModel, AttendanceModel, NoticeModel, LeaveRequestModel, TimetableModel, EnrollmentModel, MarkModel, type Notice } from "@workspace/db";
import { authenticate, requireRole } from "../middlewares/auth";
import { lookup, countBy } from "../lib/lookup";

const router = Router();

const percentage = (present: number, total: number) => (total > 0 ? Math.round((present / total) * 100) : 0);

// Share of attendance records marked "present" across everything matching `filter`.
async function presentPercent(filter: Record<string, unknown>) {
  const rows = await AttendanceModel.aggregate<{ _id: string; count: number }>([
    { $match: filter },
    { $group: { _id: "$status", count: { $sum: 1 } } },
  ]);
  const total = rows.reduce((s, r) => s + r.count, 0);
  const present = rows.find(r => r._id === "present")?.count ?? 0;
  return percentage(present, total);
}

// Same as presentPercent but broken down per course.
async function presentPercentByCourse(filter: Record<string, unknown>) {
  const rows = await AttendanceModel.aggregate<{ _id: { courseId: number; status: string }; count: number }>([
    { $match: filter },
    { $group: { _id: { courseId: "$courseId", status: "$status" }, count: { $sum: 1 } } },
  ]);
  const tallies = new Map<number, { present: number; total: number }>();
  for (const { _id, count } of rows) {
    const t = tallies.get(_id.courseId) ?? { present: 0, total: 0 };
    t.total += count;
    if (_id.status === "present") t.present += count;
    tallies.set(_id.courseId, t);
  }
  return new Map([...tallies].map(([courseId, t]) => [courseId, percentage(t.present, t.total)]));
}

function latestNotices() {
  return NoticeModel.find().sort({ createdAt: -1, id: -1 }).limit(5).lean();
}

async function formatNotices(notices: Notice[]) {
  const authors = await lookup(UserModel, notices.map(n => n.authorId), ["name"]);
  return notices.map(n => ({
    id: n.id, title: n.title, content: n.content, target: n.target,
    departmentId: n.departmentId ?? null, departmentName: null,
    authorId: n.authorId, authorName: authors.get(n.authorId)?.name ?? "Unknown",
    isPinned: n.isPinned, createdAt: n.createdAt.toISOString(), updatedAt: n.updatedAt.toISOString(),
  }));
}

router.get("/admin", authenticate, requireRole("admin"), async (req, res) => {
  const [totalStudents, totalFaculty, totalDepartments, totalCourses, pendingLeaves, avgAttendance] = await Promise.all([
    UserModel.countDocuments({ role: "student" }),
    UserModel.countDocuments({ role: "faculty" }),
    DepartmentModel.countDocuments(),
    CourseModel.countDocuments(),
    LeaveRequestModel.countDocuments({ status: "pending" }),
    presentPercent({}),
  ]);

  const [recentNotices, recentLeaves, depts, attendanceByMonth] = await Promise.all([
    latestNotices(),
    LeaveRequestModel.find({ status: "pending" }).sort({ createdAt: -1, id: -1 }).limit(5).lean(),
    DepartmentModel.find().sort({ id: 1 }).lean(),
    AttendanceModel.aggregate<{ _id: { yearMonth: string; status: string }; count: number }>([
      { $group: { _id: { yearMonth: { $substrCP: ["$date", 0, 7] }, status: "$status" }, count: { $sum: 1 } } },
    ]),
  ]);

  const deptIds = depts.map(d => d.id);
  const [studentCounts, facultyCounts] = await Promise.all([
    countBy(UserModel, "departmentId", deptIds, { role: "student" }),
    countBy(UserModel, "departmentId", deptIds, { role: "faculty" }),
  ]);
  const departmentStats = depts.map(d => ({ name: d.name, studentCount: studentCounts.get(d.id) ?? 0, facultyCount: facultyCounts.get(d.id) ?? 0 }));

  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const trendMap = new Map<string, { present: number; total: number }>();
  for (const { _id: row, count } of attendanceByMonth) {
    const entry = trendMap.get(row.yearMonth) ?? { present: 0, total: 0 };
    entry.total += count;
    if (row.status === "present") entry.present += count;
    trendMap.set(row.yearMonth, entry);
  }
  const attendanceTrend = Array.from(trendMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([yearMonth, { present, total }]) => ({
      month: monthNames[parseInt(yearMonth.slice(5, 7), 10) - 1] ?? yearMonth,
      percentage: percentage(present, total),
    }));

  const leaveUsers = await lookup(UserModel, recentLeaves.map(l => l.userId), ["name", "role"]);
  const leavesWithUser = recentLeaves.map(l => {
    const user = leaveUsers.get(l.userId);
    return {
      id: l.id, userId: l.userId, userName: user?.name ?? "Unknown", userRole: user?.role ?? "student",
      type: l.type, fromDate: l.fromDate, toDate: l.toDate, reason: l.reason,
      status: l.status, adminRemark: l.adminRemark ?? null,
      reviewedBy: l.reviewedBy ?? null, reviewedByName: null,
      createdAt: l.createdAt.toISOString(),
    };
  });

  res.json({
    totalStudents, totalFaculty, totalDepartments, totalCourses, pendingLeaves, avgAttendance,
    recentNotices: await formatNotices(recentNotices),
    recentLeaves: leavesWithUser,
    departmentStats,
    attendanceTrend,
  });
});

router.get("/faculty", authenticate, requireRole("faculty"), async (req, res) => {
  const userId = req.user!.userId;
  const myCourses = await CourseModel.find({ facultyId: userId }).sort({ id: 1 }).lean();
  const courseIds = myCourses.map(c => c.id);

  const [studentIds, pendingLeaves, avgAttendance, bySubject, recentNotices, upcomingClasses] = await Promise.all([
    courseIds.length > 0 ? EnrollmentModel.distinct("studentId", { courseId: { $in: courseIds } }) : [],
    LeaveRequestModel.countDocuments({ userId, status: "pending" }),
    courseIds.length > 0 ? presentPercent({ courseId: { $in: courseIds } }) : 0,
    presentPercentByCourse({ courseId: { $in: courseIds } }),
    latestNotices(),
    TimetableModel.find({ facultyId: userId }).sort({ id: 1 }).limit(5).lean(),
  ]);

  const attendanceBySubject = myCourses.map(c => ({ courseName: c.name, percentage: bySubject.get(c.id) ?? 0 }));

  const [upcomingCourses, faculty] = await Promise.all([
    lookup(CourseModel, upcomingClasses.map(t => t.courseId), ["name", "code", "departmentId"]),
    lookup(UserModel, upcomingClasses.map(t => t.facultyId), ["name"]),
  ]);
  const upcomingWithMeta = upcomingClasses.map(t => {
    const course = upcomingCourses.get(t.courseId);
    return { id: t.id, courseId: t.courseId, courseName: course?.name ?? "", courseCode: course?.code ?? "", facultyId: t.facultyId, facultyName: faculty.get(t.facultyId)?.name ?? "", departmentId: course?.departmentId ?? null, departmentName: null, dayOfWeek: t.dayOfWeek, startTime: t.startTime, endTime: t.endTime, room: t.room, createdAt: t.createdAt.toISOString() };
  });

  res.json({ assignedCourses: myCourses.length, totalStudents: studentIds.length, pendingLeaves, avgAttendance, recentNotices: await formatNotices(recentNotices), attendanceBySubject, upcomingClasses: upcomingWithMeta });
});

router.get("/student", authenticate, requireRole("student"), async (req, res) => {
  const userId = req.user!.userId;
  const enrollments = await EnrollmentModel.find({ studentId: userId }).sort({ id: 1 }).lean();
  const courseIds = enrollments.map(e => e.courseId);

  const [overallAttendance, bySubject, courses, recentNotices, recentMarks, allMarks, student] = await Promise.all([
    courseIds.length > 0 ? presentPercent({ studentId: userId, courseId: { $in: courseIds } }) : 0,
    presentPercentByCourse({ studentId: userId, courseId: { $in: courseIds } }),
    lookup(CourseModel, courseIds, ["name"]),
    latestNotices(),
    MarkModel.find({ studentId: userId }).sort({ createdAt: -1, id: -1 }).limit(5).lean(),
    MarkModel.find({ studentId: userId }, "marksObtained maxMarks").lean(),
    UserModel.findOne({ id: userId }, "name").lean(),
  ]);

  const attendanceBySubject = courseIds.map(cid => ({ courseName: courses.get(cid)?.name ?? "", percentage: bySubject.get(cid) ?? 0 }));

  const markCourses = await lookup(CourseModel, recentMarks.map(m => m.courseId), ["name"]);
  const recentMarksWithMeta = recentMarks.map(m => ({
    id: m.id, studentId: m.studentId, studentName: student?.name ?? "", courseId: m.courseId, courseName: markCourses.get(m.courseId)?.name ?? "",
    examType: m.examType, marksObtained: m.marksObtained, maxMarks: m.maxMarks, grade: m.grade ?? null, remarks: m.remarks ?? null, createdAt: m.createdAt.toISOString(),
  }));

  const cgpa = allMarks.length > 0 ? parseFloat((allMarks.reduce((s, m) => s + (m.marksObtained / m.maxMarks) * 10, 0) / allMarks.length).toFixed(2)) : 0;

  res.json({ enrolledCourses: enrollments.length, overallAttendance, cgpa, recentNotices: await formatNotices(recentNotices), attendanceBySubject, recentMarks: recentMarksWithMeta });
});

export default router;
