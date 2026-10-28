// Data-validation tests for the MongoDB layer: required fields, enums, ranges,
// unique constraints, defaults and integer id allocation. They run against a
// throwaway in-memory MongoDB, so no database needs to be provisioned.
import { before, after, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { MongoMemoryServer } from "mongodb-memory-server";
import {
  connectDb,
  disconnectDb,
  allModels,
  nextIds,
  UserModel,
  DepartmentModel,
  CourseModel,
  EnrollmentModel,
  AttendanceModel,
  MarkModel,
  NoticeModel,
  TimetableModel,
  ExamSeatingModel,
} from "./index";
import mongoose from "mongoose";

let server: MongoMemoryServer;

before(async () => {
  server = await MongoMemoryServer.create();
  process.env.MONGODB_URI = server.getUri("university_ms_test");
  await connectDb();
});

after(async () => {
  await disconnectDb();
  await server.stop();
});

beforeEach(async () => {
  await Promise.all(allModels.map((m) => m.deleteMany({})));
  await mongoose.connection.collection("counters").deleteMany({});
});

const validUser = (over: Record<string, unknown> = {}) => ({
  name: "Test User",
  email: "test@university.edu",
  passwordHash: "hash",
  ...over,
});

async function rejectsWith(promise: Promise<unknown>, check: (err: any) => boolean) {
  await assert.rejects(promise, (err: any) => {
    assert.ok(check(err), `unexpected error: ${err?.name}: ${err?.message}`);
    return true;
  });
}

// Payloads that are deliberately invalid for the model's TypeScript types.
const invalid = (payload: Record<string, unknown>) => payload as never;

const failsValidationOn = (field: string) => (err: any) => err.name === "ValidationError" && field in err.errors;
const isDuplicateKey = (err: any) => err.code === 11000;

describe("integer ids", () => {
  it("assigns sequential ids per collection", async () => {
    const a = await DepartmentModel.create({ name: "A", code: "A" });
    const b = await DepartmentModel.create({ name: "B", code: "B" });
    const user = await UserModel.create(validUser());
    assert.deepEqual([a.id, b.id], [1, 2]);
    assert.equal(user.id, 1, "each collection has its own counter");
  });

  it("never hands out the same id to concurrent inserts", async () => {
    const created = await Promise.all(
      Array.from({ length: 25 }, (_, i) => DepartmentModel.create({ name: `D${i}`, code: `D${i}` })),
    );
    const ids = created.map((d) => d.id);
    assert.equal(new Set(ids).size, 25);
  });

  it("reserves a contiguous block with nextIds", async () => {
    assert.deepEqual(await nextIds("blocks", 3), [1, 2, 3]);
    assert.deepEqual(await nextIds("blocks", 2), [4, 5]);
    assert.deepEqual(await nextIds("blocks", 0), []);
  });

  it("keeps the id stable when an update tries to change it", async () => {
    const dept = await DepartmentModel.create({ name: "A", code: "A" });
    await DepartmentModel.updateOne({ id: dept.id }, { $set: { id: 99, name: "Renamed" } });
    const reloaded = await DepartmentModel.findOne({ code: "A" }).lean();
    assert.equal(reloaded?.id, dept.id);
    assert.equal(reloaded?.name, "Renamed");
  });
});

describe("required fields", () => {
  it("rejects a user without a name", async () => {
    await rejectsWith(UserModel.create(validUser({ name: undefined })), failsValidationOn("name"));
  });

  it("rejects a mark without marksObtained", async () => {
    await rejectsWith(
      MarkModel.create({ studentId: 1, courseId: 1, examType: "final", maxMarks: 100 }),
      failsValidationOn("marksObtained"),
    );
  });

  it("rejects a notice without an author", async () => {
    await rejectsWith(NoticeModel.create({ title: "T", content: "C" }), failsValidationOn("authorId"));
  });
});

describe("enums", () => {
  it("rejects an unknown user role", async () => {
    await rejectsWith(UserModel.create(validUser({ role: "superuser" })), failsValidationOn("role"));
  });

  it("rejects an unknown attendance status", async () => {
    await rejectsWith(
      AttendanceModel.create(invalid({ studentId: 1, courseId: 1, date: "2025-08-04", status: "maybe" })),
      failsValidationOn("status"),
    );
  });

  it("rejects a timetable day outside Monday-Saturday", async () => {
    await rejectsWith(
      TimetableModel.create(invalid({ courseId: 1, facultyId: 1, dayOfWeek: "Sunday", startTime: "09:00", endTime: "10:00", room: "R1" })),
      failsValidationOn("dayOfWeek"),
    );
  });

  it("rejects an unknown exam type on marks", async () => {
    await rejectsWith(
      MarkModel.create(invalid({ studentId: 1, courseId: 1, examType: "quiz", marksObtained: 5, maxMarks: 10 })),
      failsValidationOn("examType"),
    );
  });
});

describe("ranges and formats", () => {
  it("rejects negative marks", async () => {
    await rejectsWith(
      MarkModel.create({ studentId: 1, courseId: 1, examType: "final", marksObtained: -1, maxMarks: 100 }),
      failsValidationOn("marksObtained"),
    );
  });

  it("rejects zero max marks", async () => {
    await rejectsWith(
      MarkModel.create({ studentId: 1, courseId: 1, examType: "final", marksObtained: 0, maxMarks: 0 }),
      failsValidationOn("maxMarks"),
    );
  });

  it("rejects zero credits", async () => {
    await rejectsWith(CourseModel.create({ name: "C", code: "C1", credits: 0 }), failsValidationOn("credits"));
  });

  it("rejects fractional references", async () => {
    await rejectsWith(UserModel.create(validUser({ departmentId: 1.5 })), failsValidationOn("departmentId"));
  });

  it("rejects a malformed email", async () => {
    await rejectsWith(UserModel.create(validUser({ email: "not-an-email" })), failsValidationOn("email"));
  });

  it("allows null for optional references", async () => {
    const user = await UserModel.create(validUser({ departmentId: null, semesterId: null }));
    assert.equal(user.departmentId, null);
  });
});

describe("unique constraints", () => {
  it("rejects a duplicate email, ignoring case", async () => {
    await UserModel.create(validUser());
    await rejectsWith(UserModel.create(validUser({ email: "TEST@university.edu" })), isDuplicateKey);
  });

  it("rejects a duplicate course code", async () => {
    await CourseModel.create({ name: "A", code: "C1" });
    await rejectsWith(CourseModel.create({ name: "B", code: "C1" }), isDuplicateKey);
  });

  it("rejects a duplicate department code", async () => {
    await DepartmentModel.create({ name: "A", code: "CSE" });
    await rejectsWith(DepartmentModel.create({ name: "B", code: "CSE" }), isDuplicateKey);
  });

  it("rejects enrolling the same student twice", async () => {
    await EnrollmentModel.create({ studentId: 1, courseId: 1 });
    await rejectsWith(EnrollmentModel.create({ studentId: 1, courseId: 1 }), isDuplicateKey);
    await EnrollmentModel.create({ studentId: 1, courseId: 2 });
  });

  it("allows one attendance record per student, course and day", async () => {
    const record = { studentId: 1, courseId: 1, date: "2025-08-04", status: "present" } as const;
    await AttendanceModel.create(record);
    await rejectsWith(AttendanceModel.create(record), isDuplicateKey);
    await AttendanceModel.create({ ...record, date: "2025-08-05" });
  });

  it("allows a student only one seat per exam", async () => {
    await ExamSeatingModel.create({ examId: 1, studentId: 1, room: "R1", seatNumber: 1 });
    await rejectsWith(ExamSeatingModel.create({ examId: 1, studentId: 1, room: "R1", seatNumber: 2 }), isDuplicateKey);
  });
});

describe("defaults and timestamps", () => {
  it("applies column defaults", async () => {
    const user = await UserModel.create(validUser());
    assert.equal(user.role, "student");
    assert.equal(user.isActive, true);
    assert.equal(user.phone, null);

    const notice = await NoticeModel.create({ title: "T", content: "C", authorId: 1 });
    assert.equal(notice.target, "all");
    assert.equal(notice.isPinned, false);

    const attendance = await AttendanceModel.create({ studentId: 1, courseId: 1, date: "2025-08-04" });
    assert.equal(attendance.status, "present");
  });

  it("normalises email to lower case and trims text", async () => {
    const user = await UserModel.create(validUser({ name: "  Padded  ", email: "  MiXeD@University.edu " }));
    assert.equal(user.name, "Padded");
    assert.equal(user.email, "mixed@university.edu");
  });

  it("stamps createdAt and bumps updatedAt on update", async () => {
    const dept = await DepartmentModel.create({ name: "A", code: "A" });
    assert.ok(dept.createdAt instanceof Date);
    await new Promise((r) => setTimeout(r, 15));
    const updated = await DepartmentModel.findOneAndUpdate({ id: dept.id }, { $set: { name: "B" } }, { returnDocument: "after" }).lean();
    assert.ok(updated!.updatedAt.getTime() > dept.updatedAt.getTime());
    assert.equal(updated!.createdAt.getTime(), dept.createdAt.getTime());
  });
});
