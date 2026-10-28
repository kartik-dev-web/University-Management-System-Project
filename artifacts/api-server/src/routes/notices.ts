import { Router } from "express";
import { z } from "zod/v4";
import { NoticeModel, UserModel, DepartmentModel, type Notice } from "@workspace/db";
import { authenticate, requireRole } from "../middlewares/auth";
import { validateBody } from "../middlewares/validate";
import { logAudit } from "../lib/audit";
import { lookup, nameOf, parsePaging } from "../lib/lookup";

const router = Router();

const noticeSchema = z.object({
  title: z.string().min(1),
  content: z.string().min(1),
  target: z.enum(["all", "students", "faculty", "department"]),
  departmentId: z.number().int().optional().nullable(),
  isPinned: z.boolean().optional(),
});

async function formatNotices(notices: Notice[]) {
  const [authors, depts] = await Promise.all([
    lookup(UserModel, notices.map(n => n.authorId), ["name"]),
    lookup(DepartmentModel, notices.map(n => n.departmentId), ["name"]),
  ]);
  return notices.map(n => ({
    id: n.id, title: n.title, content: n.content, target: n.target,
    departmentId: n.departmentId ?? null, departmentName: nameOf(depts, n.departmentId),
    authorId: n.authorId, authorName: authors.get(n.authorId)?.name ?? "Unknown",
    isPinned: n.isPinned, createdAt: n.createdAt.toISOString(), updatedAt: n.updatedAt.toISOString(),
  }));
}

router.get("/", authenticate, async (req, res) => {
  const { target, page, limit } = req.query as Record<string, string>;
  const { limitNum, offset } = parsePaging(page, limit);
  const filter: Record<string, unknown> = {};
  if (target) filter.target = target;
  const rows = await NoticeModel.find(filter)
    .sort({ isPinned: -1, createdAt: -1, id: -1 })
    .skip(offset)
    .limit(limitNum)
    .lean();
  res.json(await formatNotices(rows));
});

router.post("/", authenticate, requireRole("admin"), validateBody(noticeSchema), async (req, res) => {
  const { title, content, target, departmentId, isPinned } = req.body;
  const n = (await NoticeModel.create({ title, content, target, departmentId: departmentId ?? null, authorId: req.user!.userId, isPinned: isPinned ?? false })).toObject();
  await logAudit(req, "notice.create", "notice", n.id, { title: n.title, target: n.target });
  res.status(201).json((await formatNotices([n]))[0]);
});

router.get("/:id", authenticate, async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const n = await NoticeModel.findOne({ id }).lean();
  if (!n) { res.status(404).json({ error: "Notice not found" }); return; }
  res.json((await formatNotices([n]))[0]);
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
  const n = await NoticeModel.findOneAndUpdate({ id }, { $set: update }, { returnDocument: "after", runValidators: true }).lean();
  if (!n) { res.status(404).json({ error: "Notice not found" }); return; }
  await logAudit(req, "notice.update", "notice", n.id, { fields: Object.keys(update) });
  res.json((await formatNotices([n]))[0]);
});

router.delete("/:id", authenticate, requireRole("admin"), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  await NoticeModel.deleteOne({ id });
  await logAudit(req, "notice.delete", "notice", id);
  res.json({ message: "Notice deleted" });
});

export default router;
