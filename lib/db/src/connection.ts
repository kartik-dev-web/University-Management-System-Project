import mongoose, { type Model } from "mongoose";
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
  AuditLogModel,
  ExamModel,
  ExamSeatingModel,
  RevaluationRequestModel,
} from "./models";

export const allModels: Model<any>[] = [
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
  AuditLogModel,
  ExamModel,
  ExamSeatingModel,
  RevaluationRequestModel,
];

const DEFAULT_DB_NAME = "university_ms";

// Serverless instances are reused across invocations, so the connection is
// cached on globalThis; module state alone would reconnect on every hot start.
const globalForDb = globalThis as typeof globalThis & { __mongoConnection?: Promise<typeof mongoose> };

function connect(): Promise<typeof mongoose> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    return Promise.reject(
      new Error("MONGODB_URI must be set, e.g. mongodb://127.0.0.1:27017/university_ms"),
    );
  }

  // Without a database in the URI path MongoDB silently uses "test".
  const uriHasDatabase = /^mongodb(\+srv)?:\/\/[^/]+\/[^/?]+/.test(uri);
  const dbName = process.env.MONGODB_DB ?? (uriHasDatabase ? undefined : DEFAULT_DB_NAME);

  return mongoose
    .connect(uri, {
      dbName,
      serverSelectionTimeoutMS: 10_000,
      // One request per serverless instance; a small pool avoids exhausting Atlas connections.
      maxPoolSize: process.env.VERCEL ? 3 : 10,
    })
    .then(async (m) => {
      // Build the unique/secondary indexes before serving traffic so constraints
      // like "one account per email" hold from the first write.
      await Promise.all(allModels.map((model) => model.init()));
      return m;
    });
}

/** Connects once and reuses the connection; safe to call from every request. */
export function connectDb(): Promise<typeof mongoose> {
  if (!globalForDb.__mongoConnection) {
    const attempt = connect();
    // A failed attempt must not be cached, otherwise the process never recovers.
    attempt.catch(() => {
      if (globalForDb.__mongoConnection === attempt) globalForDb.__mongoConnection = undefined;
    });
    globalForDb.__mongoConnection = attempt;
  }
  return globalForDb.__mongoConnection;
}

export async function disconnectDb(): Promise<void> {
  globalForDb.__mongoConnection = undefined;
  await mongoose.disconnect();
}
