import { Router } from "express";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import { db, usersTable, departmentsTable, semestersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { authenticate, signToken } from "../middlewares/auth";
import { logAudit } from "../lib/audit";

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many login attempts. Please try again later." },
});

router.post("/login", loginLimiter, async (req, res) => {
  const { email, password } = req.body as { email: string; password: string };
  if (!email || !password) {
    res.status(400).json({ error: "Email and password are required" });
    return;
  }

  const [user] = await db.select().from(usersTable).where(eq(usersTable.email, email.toLowerCase())).limit(1);
  if (!user) {
    await logAudit(req, "auth.login.failed", "user", null, { email: email.toLowerCase(), reason: "unknown_email" });
    res.status(401).json({ error: "Invalid credentials" });
    return;
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    await logAudit(req, "auth.login.failed", "user", user.id, { reason: "invalid_password" }, { userId: user.id, email: user.email });
    res.status(401).json({ error: "Invalid credentials" });
    return;
  }

  if (!user.isActive) {
    await logAudit(req, "auth.login.failed", "user", user.id, { reason: "inactive_account" }, { userId: user.id, email: user.email });
    res.status(403).json({ error: "Account is inactive" });
    return;
  }

  await logAudit(req, "auth.login.success", "user", user.id, undefined, { userId: user.id, email: user.email });

  const token = signToken({ userId: user.id, role: user.role, email: user.email });

  let departmentName: string | null = null;
  if (user.departmentId) {
    const [dept] = await db.select().from(departmentsTable).where(eq(departmentsTable.id, user.departmentId)).limit(1);
    departmentName = dept?.name ?? null;
  }

  let semesterName: string | null = null;
  if (user.semesterId) {
    const [sem] = await db.select().from(semestersTable).where(eq(semestersTable.id, user.semesterId)).limit(1);
    semesterName = sem?.name ?? null;
  }

  res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone ?? null,
      avatar: user.avatar ?? null,
      departmentId: user.departmentId ?? null,
      departmentName,
      rollNumber: user.rollNumber ?? null,
      employeeId: user.employeeId ?? null,
      semesterId: user.semesterId ?? null,
      semesterName,
      isActive: user.isActive,
      createdAt: user.createdAt.toISOString(),
    },
  });
});

router.get("/me", authenticate, async (req, res) => {
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, req.user!.userId)).limit(1);
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  let departmentName: string | null = null;
  if (user.departmentId) {
    const [dept] = await db.select().from(departmentsTable).where(eq(departmentsTable.id, user.departmentId)).limit(1);
    departmentName = dept?.name ?? null;
  }

  let semesterName: string | null = null;
  if (user.semesterId) {
    const [sem] = await db.select().from(semestersTable).where(eq(semestersTable.id, user.semesterId)).limit(1);
    semesterName = sem?.name ?? null;
  }

  res.json({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone ?? null,
    avatar: user.avatar ?? null,
    departmentId: user.departmentId ?? null,
    departmentName,
    rollNumber: user.rollNumber ?? null,
    employeeId: user.employeeId ?? null,
    semesterId: user.semesterId ?? null,
    semesterName,
    isActive: user.isActive,
    createdAt: user.createdAt.toISOString(),
  });
});

router.post("/change-password", authenticate, async (req, res) => {
  const { currentPassword, newPassword } = req.body as { currentPassword: string; newPassword: string };
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, req.user!.userId)).limit(1);
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  const valid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!valid) {
    res.status(400).json({ error: "Current password is incorrect" });
    return;
  }
  const hash = await bcrypt.hash(newPassword, 10);
  await db.update(usersTable).set({ passwordHash: hash }).where(eq(usersTable.id, user.id));
  res.json({ message: "Password changed successfully" });
});

export default router;
