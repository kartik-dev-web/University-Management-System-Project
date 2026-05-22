import { Router } from "express";
import { db, leaveRequestsTable, usersTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { authenticate, requireRole } from "../middlewares/auth";

const router = Router();

async function formatLeave(l: typeof leaveRequestsTable.$inferSelect) {
  const [user] = await db.select({ name: usersTable.name, role: usersTable.role }).from(usersTable).where(eq(usersTable.id, l.userId)).limit(1);
  let reviewedByName: string | null = null;
  if (l.reviewedBy) {
    const [r] = await db.select({ name: usersTable.name }).from(usersTable).where(eq(usersTable.id, l.reviewedBy)).limit(1);
    reviewedByName = r?.name ?? null;
  }
  return { id: l.id, userId: l.userId, userName: user?.name ?? "", userRole: user?.role ?? "student", type: l.type, fromDate: l.fromDate, toDate: l.toDate, reason: l.reason, status: l.status, adminRemark: l.adminRemark ?? null, reviewedBy: l.reviewedBy ?? null, reviewedByName, createdAt: l.createdAt.toISOString() };
}

router.get("/", authenticate, async (req, res) => {
  const { status, userId } = req.query as Record<string, string>;
  const conditions = [];
  if (status) conditions.push(eq(leaveRequestsTable.status, status));
  if (userId) conditions.push(eq(leaveRequestsTable.userId, parseInt(userId, 10)));
  else if (req.user!.role !== "admin") conditions.push(eq(leaveRequestsTable.userId, req.user!.userId));
  const rows = await db.select().from(leaveRequestsTable).where(conditions.length > 0 ? and(...conditions) : undefined).orderBy(leaveRequestsTable.createdAt);
  res.json(await Promise.all(rows.map(formatLeave)));
});

router.post("/", authenticate, async (req, res) => {
  const { type, fromDate, toDate, reason } = req.body;
  if (!type || !fromDate || !toDate || !reason) { res.status(400).json({ error: "type, fromDate, toDate, reason required" }); return; }
  const [l] = await db.insert(leaveRequestsTable).values({ userId: req.user!.userId, type, fromDate, toDate, reason, status: "pending" }).returning();
  res.status(201).json(await formatLeave(l));
});

router.get("/:id", authenticate, async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const [l] = await db.select().from(leaveRequestsTable).where(eq(leaveRequestsTable.id, id)).limit(1);
  if (!l) { res.status(404).json({ error: "Leave request not found" }); return; }
  res.json(await formatLeave(l));
});

router.patch("/:id", authenticate, requireRole("admin"), async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { status, adminRemark } = req.body;
  const update: Record<string, unknown> = {};
  if (status !== undefined) { update.status = status; update.reviewedBy = req.user!.userId; }
  if (adminRemark !== undefined) update.adminRemark = adminRemark;
  const [l] = await db.update(leaveRequestsTable).set(update).where(eq(leaveRequestsTable.id, id)).returning();
  if (!l) { res.status(404).json({ error: "Leave request not found" }); return; }
  res.json(await formatLeave(l));
});

export default router;
