import { Router } from "express";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import { UserModel, DepartmentModel, SemesterModel, type User } from "@workspace/db";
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

async function formatUser(user: User) {
  const [dept, sem] = await Promise.all([
    user.departmentId ? DepartmentModel.findOne({ id: user.departmentId }, "name").lean() : null,
    user.semesterId ? SemesterModel.findOne({ id: user.semesterId }, "name").lean() : null,
  ]);
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone ?? null,
    avatar: user.avatar ?? null,
    departmentId: user.departmentId ?? null,
    departmentName: dept?.name ?? null,
    rollNumber: user.rollNumber ?? null,
    employeeId: user.employeeId ?? null,
    semesterId: user.semesterId ?? null,
    semesterName: sem?.name ?? null,
    isActive: user.isActive,
    createdAt: user.createdAt.toISOString(),
  };
}

router.post("/login", loginLimiter, async (req, res) => {
  const { email, password } = req.body as { email: unknown; password: unknown };
  // Reject non-strings so a JSON body like {"email": {"$ne": null}} can never reach the query.
  if (typeof email !== "string" || typeof password !== "string" || !email || !password) {
    res.status(400).json({ error: "Email and password are required" });
    return;
  }

  const user = await UserModel.findOne({ email: email.toLowerCase() }).lean();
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

  res.json({ token, user: await formatUser(user) });
});

router.get("/me", authenticate, async (req, res) => {
  const user = await UserModel.findOne({ id: req.user!.userId }).lean();
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  res.json(await formatUser(user));
});

router.post("/change-password", authenticate, async (req, res) => {
  const { currentPassword, newPassword } = req.body as { currentPassword: string; newPassword: string };
  const user = await UserModel.findOne({ id: req.user!.userId }).lean();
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
  await UserModel.updateOne({ id: user.id }, { $set: { passwordHash: hash } });
  res.json({ message: "Password changed successfully" });
});

export default router;
