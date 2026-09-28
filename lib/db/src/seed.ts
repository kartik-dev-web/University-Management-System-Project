import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db, pool } from "./index";
import {
  usersTable,
  departmentsTable,
  semestersTable,
  coursesTable,
  enrollmentsTable,
  attendanceTable,
  marksTable,
  noticesTable,
  leaveRequestsTable,
  timetableTable,
} from "./schema";

const DEPARTMENTS = [
  { name: "Computer Science", code: "CSE" },
  { name: "Electronics & Communication", code: "ECE" },
  { name: "Mechanical Engineering", code: "MECH" },
  { name: "Civil Engineering", code: "CIVIL" },
  { name: "Business Administration", code: "MBA" },
];

const SEMESTERS = [
  { name: "Semester 1", startDate: "2025-01-06", endDate: "2025-05-16", isActive: false },
  { name: "Semester 2", startDate: "2025-07-14", endDate: "2025-11-21", isActive: true },
];

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
const SLOTS = [
  { startTime: "09:00", endTime: "10:00" },
  { startTime: "10:00", endTime: "11:00" },
  { startTime: "11:15", endTime: "12:15" },
  { startTime: "13:15", endTime: "14:15" },
];

function hash(password: string) {
  return bcrypt.hash(password, 10);
}

function grade(pct: number): string {
  if (pct >= 90) return "O";
  if (pct >= 80) return "A+";
  if (pct >= 70) return "A";
  if (pct >= 60) return "B+";
  if (pct >= 50) return "B";
  if (pct >= 40) return "C";
  return "F";
}

async function seed() {
  console.log("Seeding demo data...");

  const [admin] = await db
    .insert(usersTable)
    .values({
      name: "Admin User",
      email: "admin@university.edu",
      passwordHash: await hash("Admin@123"),
      role: "admin",
      isActive: true,
    })
    .returning();

  const departments = await db.insert(departmentsTable).values(DEPARTMENTS).returning();
  const semesters = await db.insert(semestersTable).values(SEMESTERS).returning();
  const activeSemester = semesters.find((s) => s.isActive) ?? semesters[0];

  const facultyPasswordHash = await hash("Faculty@123");
  const facultyRows = await db
    .insert(usersTable)
    .values(
      Array.from({ length: 10 }, (_, i) => ({
        name: `Faculty ${i + 1}`,
        email: `faculty${i + 1}@university.edu`,
        passwordHash: facultyPasswordHash,
        role: "faculty",
        departmentId: departments[i % departments.length].id,
        employeeId: `EMP${String(i + 1).padStart(3, "0")}`,
        isActive: true,
      })),
    )
    .returning();
  // Primary demo faculty login matches replit.md exactly
  await db.update(usersTable).set({ email: "faculty@university.edu" }).where(eq(usersTable.id, facultyRows[0].id));
  facultyRows[0].email = "faculty@university.edu";

  const studentPasswordHash = await hash("Student@123");
  const studentRows = await db
    .insert(usersTable)
    .values(
      Array.from({ length: 20 }, (_, i) => ({
        name: `Student ${i + 1}`,
        email: `student${i + 1}@university.edu`,
        passwordHash: studentPasswordHash,
        role: "student",
        departmentId: departments[i % departments.length].id,
        semesterId: activeSemester.id,
        rollNumber: `ROLL${String(i + 1).padStart(3, "0")}`,
        isActive: true,
      })),
    )
    .returning();
  await db.update(usersTable).set({ email: "student@university.edu" }).where(eq(usersTable.id, studentRows[0].id));
  studentRows[0].email = "student@university.edu";

  const courseNames = [
    "Data Structures", "Algorithms", "Operating Systems", "Database Systems",
    "Computer Networks", "Digital Electronics", "Signals & Systems", "Thermodynamics",
    "Fluid Mechanics", "Structural Analysis", "Surveying", "Business Analytics",
  ];
  const courses = await db
    .insert(coursesTable)
    .values(
      courseNames.map((name, i) => ({
        name,
        code: `C${String(i + 1).padStart(3, "0")}`,
        credits: 3 + (i % 2),
        departmentId: departments[i % departments.length].id,
        semesterId: activeSemester.id,
        facultyId: facultyRows[i % facultyRows.length].id,
      })),
    )
    .returning();

  // Enroll each student in 2-3 courses from their department (+ one cross-department elective)
  const enrollmentRows: { studentId: number; courseId: number }[] = [];
  for (const student of studentRows) {
    const deptCourses = courses.filter((c) => c.departmentId === student.departmentId);
    const picks = deptCourses.length > 0 ? deptCourses.slice(0, 2) : courses.slice(0, 2);
    for (const c of picks) enrollmentRows.push({ studentId: student.id, courseId: c.id });
    enrollmentRows.push({ studentId: student.id, courseId: courses[(student.id + 3) % courses.length].id });
  }
  await db.insert(enrollmentsTable).values(enrollmentRows).onConflictDoNothing();

  // Attendance: ~12 sessions per enrollment, weighted mostly present
  const attendanceRows: (typeof attendanceTable.$inferInsert)[] = [];
  const attendanceDates = Array.from({ length: 12 }, (_, i) => {
    const d = new Date("2025-08-04");
    d.setDate(d.getDate() + i * 3);
    return d.toISOString().slice(0, 10);
  });
  for (const { studentId, courseId } of enrollmentRows) {
    const faculty = courses.find((c) => c.id === courseId)?.facultyId ?? admin.id;
    for (const date of attendanceDates) {
      const roll = Math.random();
      const status = roll < 0.78 ? "present" : roll < 0.92 ? "absent" : "late";
      attendanceRows.push({ studentId, courseId, date, status, markedBy: faculty });
    }
  }
  if (attendanceRows.length > 0) {
    await db.insert(attendanceTable).values(attendanceRows);
  }

  // Marks: one midterm + one final per enrollment
  const marksRows: (typeof marksTable.$inferInsert)[] = [];
  for (const { studentId, courseId } of enrollmentRows) {
    for (const examType of ["midterm", "final"] as const) {
      const maxMarks = examType === "midterm" ? 30 : 70;
      const marksObtained = Math.round(maxMarks * (0.5 + Math.random() * 0.5));
      marksRows.push({
        studentId,
        courseId,
        examType,
        marksObtained,
        maxMarks,
        grade: grade((marksObtained / maxMarks) * 100),
      });
    }
  }
  if (marksRows.length > 0) {
    await db.insert(marksTable).values(marksRows);
  }

  await db.insert(noticesTable).values([
    { title: "Welcome to Semester 2", content: "Classes begin July 14. Please check your timetable.", target: "all", authorId: admin.id, isPinned: true },
    { title: "Mid-term Exam Schedule Released", content: "Mid-term exams start next month. See the notice board for the full schedule.", target: "students", authorId: admin.id, isPinned: true },
    { title: "Faculty Meeting", content: "Department heads meeting on Friday at 3 PM.", target: "faculty", authorId: admin.id, isPinned: false },
    { title: "Library Hours Extended", content: "Library will remain open until 10 PM during exam season.", target: "all", authorId: admin.id, isPinned: false },
    { title: "Fee Payment Deadline", content: "Semester fee payment deadline is the end of this month.", target: "students", authorId: admin.id, isPinned: false },
    { title: "Placement Drive", content: "Campus placement drive scheduled next week. Register with the placement cell.", target: "students", authorId: admin.id, isPinned: false },
    { title: "Holiday Notice", content: "Institute will remain closed for the upcoming public holiday.", target: "all", authorId: admin.id, isPinned: false },
    { title: "Faculty Development Program", content: "FDP on modern pedagogy scheduled for faculty members.", target: "faculty", authorId: admin.id, isPinned: false },
  ]);

  await db.insert(leaveRequestsTable).values([
    ...studentRows.slice(0, 6).map((s, i) => ({
      userId: s.id,
      type: i % 2 === 0 ? "sick" : "casual",
      fromDate: "2025-09-10",
      toDate: "2025-09-12",
      reason: "Personal reasons",
      status: i < 3 ? "approved" : "pending",
      reviewedBy: i < 3 ? admin.id : null,
    })),
    ...facultyRows.slice(0, 4).map((f, i) => ({
      userId: f.id,
      type: "casual",
      fromDate: "2025-09-15",
      toDate: "2025-09-16",
      reason: "Conference attendance",
      status: i < 2 ? "approved" : i === 2 ? "rejected" : "pending",
      reviewedBy: i < 3 ? admin.id : null,
      adminRemark: i === 2 ? "Overlaps with exam duty" : null,
    })),
  ]);

  // Timetable: 22 slots across days/courses
  const timetableRows: (typeof timetableTable.$inferInsert)[] = [];
  let slotIndex = 0;
  outer: for (const day of DAYS) {
    for (const slot of SLOTS) {
      if (timetableRows.length >= 22) break outer;
      const course = courses[slotIndex % courses.length];
      timetableRows.push({
        courseId: course.id,
        facultyId: course.facultyId ?? facultyRows[0].id,
        dayOfWeek: day,
        startTime: slot.startTime,
        endTime: slot.endTime,
        room: `Room ${100 + (slotIndex % 8)}`,
      });
      slotIndex++;
    }
  }
  await db.insert(timetableTable).values(timetableRows);

  console.log("Seed complete:");
  console.log(`  1 admin, ${facultyRows.length} faculty, ${studentRows.length} students`);
  console.log(`  ${departments.length} departments, ${courses.length} courses`);
  console.log(`  ${attendanceRows.length} attendance records, ${marksRows.length} mark entries`);
  console.log(`  8 notices, ${6 + 4} leave requests, ${timetableRows.length} timetable slots`);
  console.log("Demo logins: admin@university.edu / Admin@123, faculty@university.edu / Faculty@123, student@university.edu / Student@123");
}

seed()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
