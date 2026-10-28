import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod/v4";
import { UserModel, DepartmentModel, SemesterModel, type User } from "@workspace/db";
import { authenticate, requireRole } from "../middlewares/auth";
import { validateBody } from "../middlewares/validate";
import { logAudit } from "../lib/audit";
import { lookup, nameOf, containsRegex } from "../lib/lookup";

const router = Router();

const createUserSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(8),
  role: z.enum(["admin", "faculty", "student"]),
  phone: z.string().optional().nullable(),
  departmentId: z.number().int().optional().nullable(),
  rollNumber: z.string().optional().nullable(),
  employeeId: z.string().optional().nullable(),
  semesterId: z.number().int().optional().nullable(),
});

const updateUserSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  phone: z.string().optional().nullable(),
  departmentId: z.number().int().optional().nullable(),
  rollNumber: z.string().optional().nullable(),
  employeeId: z.string().optional().nullable(),
  semesterId: z.number().int().optional().nullable(),
  isActive: z.boolean(),
  avatar: z.string().optional().nullable(),
}).partial();

async function formatUsers(users: User[]) {
  const [depts, sems] = await Promise.all([
    lookup(DepartmentModel, users.map(u => u.departmentId), ["name"]),
    lookup(SemesterModel, users.map(u => u.semesterId), ["name"]),
  ]);
  return users.map(user => ({
    id: user.id, name: user.name, email: user.email, role: user.role,
    phone: user.phone ?? null, avatar: user.avatar ?? null,
    departmentId: user.departmentId ?? null, departmentName: nameOf(depts, user.departmentId),
    rollNumber: user.rollNumber ?? null, employeeId: user.employeeId ?? null,
    semesterId: user.semesterId ?? null, semesterName: nameOf(sems, user.semesterId),
    isActive: user.isActive, createdAt: user.createdAt.toISOString(),
  }));
}

router.get("/", authenticate, requireRole("admin"), async (req, res) => {
  const { role, departmentId, search, page = "1", limit = "20" } = req.query as Record<string, string>;
  const pageNum = parseInt(page, 10);
  const limitNum = parseInt(limit, 10);
  const offset = (pageNum - 1) * limitNum;

  const filter: Record<string, unknown> = {};
  if (role) filter.role = role;
  if (departmentId) filter.departmentId = parseInt(departmentId, 10);
  if (search) {
    const pattern = containsRegex(search);
    filter.$or = [{ name: pattern }, { email: pattern }];
  }

  const [total, rows] = await Promise.all([
    UserModel.countDocuments(filter),
    UserModel.find(filter).sort({ createdAt: 1, id: 1 }).skip(offset).limit(limitNum).lean(),
  ]);
  res.json({ data: await formatUsers(rows), total, page: pageNum, limit: limitNum });
});

router.post("/", authenticate, requireRole("admin"), validateBody(createUserSchema), async (req, res) => {
  const { name, email, password, role, phone, departmentId, rollNumber, employeeId, semesterId } = req.body;
  const passwordHash = await bcrypt.hash(password, 10);
  const user = (await UserModel.create({
    name, email: email.toLowerCase(), passwordHash, role, phone, departmentId, rollNumber, employeeId, semesterId,
  })).toObject();
  await logAudit(req, "user.create", "user", user.id, { role: user.role, email: user.email });
  res.status(201).json((await formatUsers([user]))[0]);
});

router.get("/:id", authenticate, requireRole("admin"), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const user = await UserModel.findOne({ id }).lean();
  if (!user) { res.status(404).json({ error: "User not found" }); return; }
  res.json((await formatUsers([user]))[0]);
});

router.patch("/:id", authenticate, requireRole("admin"), validateBody(updateUserSchema), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const { name, email, phone, departmentId, rollNumber, employeeId, semesterId, isActive, avatar } = req.body;
  const update: Record<string, unknown> = {};
  if (name !== undefined) update.name = name;
  if (email !== undefined) update.email = email.toLowerCase();
  if (phone !== undefined) update.phone = phone;
  if (departmentId !== undefined) update.departmentId = departmentId;
  if (rollNumber !== undefined) update.rollNumber = rollNumber;
  if (employeeId !== undefined) update.employeeId = employeeId;
  if (semesterId !== undefined) update.semesterId = semesterId;
  if (isActive !== undefined) update.isActive = isActive;
  if (avatar !== undefined) update.avatar = avatar;
  const user = await UserModel.findOneAndUpdate({ id }, { $set: update }, { returnDocument: "after", runValidators: true }).lean();
  if (!user) { res.status(404).json({ error: "User not found" }); return; }
  await logAudit(req, "user.update", "user", user.id, { fields: Object.keys(update) });
  res.json((await formatUsers([user]))[0]);
});

router.delete("/:id", authenticate, requireRole("admin"), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  await UserModel.deleteOne({ id });
  await logAudit(req, "user.delete", "user", id);
  res.json({ message: "User deleted" });
});

export default router;
