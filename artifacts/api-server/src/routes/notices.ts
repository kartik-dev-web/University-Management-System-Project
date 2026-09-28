import { Router } from "express";
import { z } from "zod/v4";
import { db, noticesTable, usersTable, departmentsTable } from "@workspace/db";
import { eq, and, sql, desc } from "drizzle-orm";
import { authenticate, requireRole } from "../middlewares/auth";
import { validateBody } from "../middlewares/validate";
import { logAudit } from "../lib/audit";

const router = Router();

const noticeSchema = z.object({
  title: z.string().min(1),
  content: z.string().min(1),
  target: z.enum(["all", "students", "faculty", "department"]),
  departmentId: z.number().int().optional().nullable(),
  isPinned: z.boolean().optional(),
});

async function formatNotice(n: typeof noticesTable.$inferSelect) {
  const [author] = await db.select({ name: usersTable.name }).from(usersTable).where(eq(usersTable.id, n.authorId)).limit(1);
  let departmentName: string | null = null;
  if (n.departmentId) {
    const [d] = await db.select({ name: departmentsTable.name }).from(departmentsTable).where(eq(departmentsTable.id, n.departmentId)).limit(1);
    departmentName = d?.name ?? null;
  }
  return { id: n.id, title: n.title, content: n.content, target: n.target, departmentId: n.departmentId ?? null, departmentName, authorId: n.authorId, authorName: author?.name ?? "Unknown", isPinned: n.isPinned, createdAt: n.createdAt.toISOString(), updatedAt: n.updatedAt.toISOString() };
}

router.get("/", authenticate, async (req, res) => {
  const { target, page = "1", limit = "20" } = req.query as Record<string, string>;
  const conditions = [];
  if (target) conditions.push(eq(noticesTable.target, target));
  const rows = await db.select().from(noticesTable).where(conditions.length > 0 ? and(...conditions) : undefined).orderBy(desc(noticesTable.isPinned), desc(noticesTable.createdAt)).limit(parseInt(limit, 10)).offset((parseInt(page, 10) - 1) * parseInt(limit, 10));
  res.json(await Promise.all(rows.map(formatNotice)));
});

router.post("/", authenticate, requireRole("admin"), validateBody(noticeSchema), async (req, res) => {
  const { title, content, target, departmentId, isPinned } = req.body;
  const [n] = await db.insert(noticesTable).values({ title, content, target, departmentId: departmentId ?? null, authorId: req.user!.userId, isPinned: isPinned ?? false }).returning();
  await logAudit(req, "notice.create", "notice", n.id, { title: n.title, target: n.target });
  res.status(201).json(await formatNotice(n));
});

router.get("/:id", authenticate, async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const [n] = await db.select().from(noticesTable).where(eq(noticesTable.id, id)).limit(1);
  if (!n) { res.status(404).json({ error: "Notice not found" }); return; }
  res.json(await formatNotice(n));
});

router.patch("/:id", authenticate, requireRole("admin"), validateBody(noticeSchema.partial()), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const { title, content, target, departmentId, isPinned } = req.body;
  const update: Record<string, unknown> = {};
  if (title !== undefined) update.title = title;
  if (content !== undefined) update.content = content;
  if (target !== undefined) update.target = target;
  if (departmentId !== undefined) update.departmentId = departmentId;
  if (isPinned !== undefined) update.isPinned = isPinned;
  const [n] = await db.update(noticesTable).set(update).where(eq(noticesTable.id, id)).returning();
  if (!n) { res.status(404).json({ error: "Notice not found" }); return; }
  await logAudit(req, "notice.update", "notice", n.id, { fields: Object.keys(update) });
  res.json(await formatNotice(n));
});

router.delete("/:id", authenticate, requireRole("admin"), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  await db.delete(noticesTable).where(eq(noticesTable.id, id));
  await logAudit(req, "notice.delete", "notice", id);
  res.json({ message: "Notice deleted" });
});

export default router;
