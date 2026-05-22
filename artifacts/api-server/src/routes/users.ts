import { Router } from "express";
import bcrypt from "bcryptjs";
import { db, usersTable, departmentsTable, semestersTable } from "@workspace/db";
import { eq, ilike, and, sql, or } from "drizzle-orm";
import { authenticate, requireRole } from "../middlewares/auth";

const router = Router();

async function formatUser(user: typeof usersTable.$inferSelect) {
  let departmentName: string | null = null;
  if (user.departmentId) {
    const [dept] = await db.select({ name: departmentsTable.name }).from(departmentsTable).where(eq(departmentsTable.id, user.departmentId)).limit(1);
    departmentName = dept?.name ?? null;
  }
  let semesterName: string | null = null;
  if (user.semesterId) {
    const [sem] = await db.select({ name: semestersTable.name }).from(semestersTable).where(eq(semestersTable.id, user.semesterId)).limit(1);
    semesterName = sem?.name ?? null;
  }
  return {
    id: user.id, name: user.name, email: user.email, role: user.role,
    phone: user.phone ?? null, avatar: user.avatar ?? null,
    departmentId: user.departmentId ?? null, departmentName,
    rollNumber: user.rollNumber ?? null, employeeId: user.employeeId ?? null,
    semesterId: user.semesterId ?? null, semesterName,
    isActive: user.isActive, createdAt: user.createdAt.toISOString(),
  };
}

router.get("/", authenticate, async (req, res) => {
  const { role, departmentId, search, page = "1", limit = "20" } = req.query as Record<string, string>;
  const pageNum = parseInt(page, 10);
  const limitNum = parseInt(limit, 10);
  const offset = (pageNum - 1) * limitNum;

  const conditions = [];
  if (role) conditions.push(eq(usersTable.role, role));
  if (departmentId) conditions.push(eq(usersTable.departmentId, parseInt(departmentId, 10)));
  if (search) conditions.push(or(ilike(usersTable.name, `%${search}%`), ilike(usersTable.email, `%${search}%`)));

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(usersTable).where(whereClause);
  const rows = await db.select().from(usersTable).where(whereClause).orderBy(usersTable.createdAt).limit(limitNum).offset(offset);
  const data = await Promise.all(rows.map(formatUser));
  res.json({ data, total, page: pageNum, limit: limitNum });
});

router.post("/", authenticate, requireRole("admin"), async (req, res) => {
  const { name, email, password, role, phone, departmentId, rollNumber, employeeId, semesterId } = req.body;
  if (!name || !email || !password || !role) {
    res.status(400).json({ error: "name, email, password, role are required" });
    return;
  }
  const passwordHash = await bcrypt.hash(password, 10);
  const [user] = await db.insert(usersTable).values({
    name, email: email.toLowerCase(), passwordHash, role, phone, departmentId, rollNumber, employeeId, semesterId,
  }).returning();
  res.status(201).json(await formatUser(user));
});

router.get("/:id", authenticate, async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
  if (!user) { res.status(404).json({ error: "User not found" }); return; }
  res.json(await formatUser(user));
});

router.patch("/:id", authenticate, async (req, res) => {
  const id = parseInt(req.params.id, 10);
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
  const [user] = await db.update(usersTable).set(update).where(eq(usersTable.id, id)).returning();
  if (!user) { res.status(404).json({ error: "User not found" }); return; }
  res.json(await formatUser(user));
});

router.delete("/:id", authenticate, requireRole("admin"), async (req, res) => {
  const id = parseInt(req.params.id, 10);
  await db.delete(usersTable).where(eq(usersTable.id, id));
  res.json({ message: "User deleted" });
});

export default router;
