import bcrypt from "bcryptjs";
import mongoose, { type Model } from "mongoose";
import { connectDb, disconnectDb, allModels } from "./connection";
import { nextIds } from "./counters";
import {
  UserModel,
  DepartmentModel,
  SemesterModel,
  CourseModel,
  EnrollmentModel,
  AttendanceModel,
  MarkModel,
  NoticeModel,
  LeaveRequestModel,
  TimetableModel,
  type User,
  type Department,
  type Semester,
  type Course,
} from "./models";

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

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"] as const;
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

// Inserts rows with ids reserved up front, so the caller gets the assigned ids
// back in the same order it passed the rows in.
async function insert<T>(model: Model<T>, counter: string, rows: Partial<T>[]): Promise<(Partial<T> & { id: number })[]> {
  const ids = await nextIds(counter, rows.length);
  const withIds = rows.map((row, i) => ({ ...row, id: ids[i] }));
  if (withIds.length > 0) await model.insertMany(withIds);
  return withIds;
}

async function wipe() {
  await Promise.all(allModels.map((model) => model.deleteMany({})));
  await mongoose.connection.collection("counters").deleteMany({});
}

async function seed() {
  await connectDb();

  if (await UserModel.exists({})) {
    if (!process.argv.includes("--reset")) {
      console.error("The database already contains data. Re-run with --reset to wipe it and seed again.");
      process.exitCode = 1;
      return;
    }
    console.log("Resetting existing data...");
    await wipe();
  }

  console.log("Seeding demo data...");

  const [admin] = await insert<User>(UserModel, "users", [
    { name: "Admin User", email: "admin@university.edu", passwordHash: await hash("Admin@123"), role: "admin", isActive: true },
  ]);

  const departments = (await insert<Department>(DepartmentModel, "departments", DEPARTMENTS)) as (Partial<Department> & { id: number })[];
  const semesters = (await insert<Semester>(SemesterModel, "semesters", SEMESTERS)) as (Partial<Semester> & { id: number })[];
  const activeSemester = semesters.find((s) => s.isActive) ?? semesters[0];

  // The primary demo logins are faculty@/student@ (not faculty1@/student1@), as documented in the README.
  const facultyPasswordHash = await hash("Faculty@123");
  const facultyRows = await insert<User>(
    UserModel,
    "users",
    Array.from({ length: 10 }, (_, i) => ({
      name: `Faculty ${i + 1}`,
      email: i === 0 ? "faculty@university.edu" : `faculty${i + 1}@university.edu`,
      passwordHash: facultyPasswordHash,
      role: "faculty" as const,
      departmentId: departments[i % departments.length].id,
      employeeId: `EMP${String(i + 1).padStart(3, "0")}`,
      isActive: true,
    })),
  );

  const studentPasswordHash = await hash("Student@123");
  const studentRows = await insert<User>(
    UserModel,
    "users",
    Array.from({ length: 20 }, (_, i) => ({
      name: `Student ${i + 1}`,
      email: i === 0 ? "student@university.edu" : `student${i + 1}@university.edu`,
      passwordHash: studentPasswordHash,
      role: "student" as const,
      departmentId: departments[i % departments.length].id,
      semesterId: activeSemester.id,
      rollNumber: `ROLL${String(i + 1).padStart(3, "0")}`,
      isActive: true,
    })),
  );

  const courseNames = [
    "Data Structures", "Algorithms", "Operating Systems", "Database Systems",
    "Computer Networks", "Digital Electronics", "Signals & Systems", "Thermodynamics",
    "Fluid Mechanics", "Structural Analysis", "Surveying", "Business Analytics",
  ];
  const courses = (await insert<Course>(
    CourseModel,
    "courses",
    courseNames.map((name, i) => ({
      name,
      code: `C${String(i + 1).padStart(3, "0")}`,
      credits: 3 + (i % 2),
      departmentId: departments[i % departments.length].id,
      semesterId: activeSemester.id,
      facultyId: facultyRows[i % facultyRows.length].id,
    })),
  )) as (Partial<Course> & { id: number })[];

  // Enroll each student in 2-3 courses from their department (+ one cross-department elective).
  // The elective can coincide with a department course, so keep one row per (student, course).
  const enrollmentRows: { studentId: number; courseId: number }[] = [];
  const enrolled = new Set<string>();
  const enroll = (studentId: number, courseId: number) => {
    const key = `${studentId}-${courseId}`;
    if (enrolled.has(key)) return;
    enrolled.add(key);
    enrollmentRows.push({ studentId, courseId });
  };
  for (const student of studentRows) {
    const deptCourses = courses.filter((c) => c.departmentId === student.departmentId);
    const picks = deptCourses.length > 0 ? deptCourses.slice(0, 2) : courses.slice(0, 2);
    for (const c of picks) enroll(student.id, c.id);
    enroll(student.id, courses[(student.id + 3) % courses.length].id);
  }
  await insert(EnrollmentModel, "enrollments", enrollmentRows);

  // Attendance: ~12 sessions per enrollment, weighted mostly present
  const attendanceDates = Array.from({ length: 12 }, (_, i) => {
    const d = new Date("2025-08-04");
    d.setDate(d.getDate() + i * 3);
    return d.toISOString().slice(0, 10);
  });
  const attendanceRows = enrollmentRows.flatMap(({ studentId, courseId }) => {
    const faculty = courses.find((c) => c.id === courseId)?.facultyId ?? admin.id;
    return attendanceDates.map((date) => {
      const roll = Math.random();
      const status = roll < 0.78 ? "present" : roll < 0.92 ? "absent" : "late";
      return { studentId, courseId, date, status: status as "present" | "absent" | "late", markedBy: faculty };
    });
  });
  await insert(AttendanceModel, "attendance", attendanceRows);

  // Marks: one midterm + one final per enrollment
  const marksRows = enrollmentRows.flatMap(({ studentId, courseId }) =>
    (["midterm", "final"] as const).map((examType) => {
      const maxMarks = examType === "midterm" ? 30 : 70;
      const marksObtained = Math.round(maxMarks * (0.5 + Math.random() * 0.5));
      return { studentId, courseId, examType, marksObtained, maxMarks, grade: grade((marksObtained / maxMarks) * 100) };
    }),
  );
  await insert(MarkModel, "marks", marksRows);

  await insert(NoticeModel, "notices", [
    { title: "Welcome to Semester 2", content: "Classes begin July 14. Please check your timetable.", target: "all", authorId: admin.id, isPinned: true },
    { title: "Mid-term Exam Schedule Released", content: "Mid-term exams start next month. See the notice board for the full schedule.", target: "students", authorId: admin.id, isPinned: true },
    { title: "Faculty Meeting", content: "Department heads meeting on Friday at 3 PM.", target: "faculty", authorId: admin.id, isPinned: false },
    { title: "Library Hours Extended", content: "Library will remain open until 10 PM during exam season.", target: "all", authorId: admin.id, isPinned: false },
    { title: "Fee Payment Deadline", content: "Semester fee payment deadline is the end of this month.", target: "students", authorId: admin.id, isPinned: false },
    { title: "Placement Drive", content: "Campus placement drive scheduled next week. Register with the placement cell.", target: "students", authorId: admin.id, isPinned: false },
    { title: "Holiday Notice", content: "Institute will remain closed for the upcoming public holiday.", target: "all", authorId: admin.id, isPinned: false },
    { title: "Faculty Development Program", content: "FDP on modern pedagogy scheduled for faculty members.", target: "faculty", authorId: admin.id, isPinned: false },
  ]);

  await insert(LeaveRequestModel, "leave_requests", [
    ...studentRows.slice(0, 6).map((s, i) => ({
      userId: s.id,
      type: i % 2 === 0 ? "sick" : "casual",
      fromDate: "2025-09-10",
      toDate: "2025-09-12",
      reason: "Personal reasons",
      status: (i < 3 ? "approved" : "pending") as "approved" | "pending",
      reviewedBy: i < 3 ? admin.id : null,
    })),
    ...facultyRows.slice(0, 4).map((f, i) => ({
      userId: f.id,
      type: "casual",
      fromDate: "2025-09-15",
      toDate: "2025-09-16",
      reason: "Conference attendance",
      status: (i < 2 ? "approved" : i === 2 ? "rejected" : "pending") as "approved" | "rejected" | "pending",
      reviewedBy: i < 3 ? admin.id : null,
      adminRemark: i === 2 ? "Overlaps with exam duty" : null,
    })),
  ]);

  // Timetable: 22 slots across days/courses
  const timetableRows: { courseId: number; facultyId: number; dayOfWeek: (typeof DAYS)[number]; startTime: string; endTime: string; room: string }[] = [];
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
  await insert(TimetableModel, "timetable", timetableRows);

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
    await disconnectDb();
  });
