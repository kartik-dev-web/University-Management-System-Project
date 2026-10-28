import { Router } from "express";
import { z } from "zod/v4";
import { LeaveRequestModel, UserModel, type LeaveRequest } from "@workspace/db";
import { authenticate, requireRole } from "../middlewares/auth";
import { validateBody } from "../middlewares/validate";
import { logAudit } from "../lib/audit";
import { lookup, nameOf } from "../lib/lookup";

const router = Router();

const createLeaveSchema = z.object({
  type: z.string().min(1).max(50),
  fromDate: z.string().min(1),
  toDate: z.string().min(1),
  reason: z.string().min(1),
});

const reviewLeaveSchema = z.object({
  status: z.enum(["pending", "approved", "rejected"]),
  adminRemark: z.string().optional().nullable(),
}).partial();

async function formatLeaves(leaves: LeaveRequest[]) {
  const [users, reviewers] = await Promise.all([
    lookup(UserModel, leaves.map(l => l.userId), ["name", "role"]),
    lookup(UserModel, leaves.map(l => l.reviewedBy), ["name"]),
  ]);
  return leaves.map(l => {
    const user = users.get(l.userId);
    return {
      id: l.id, userId: l.userId, userName: user?.name ?? "", userRole: user?.role ?? "student",
      type: l.type, fromDate: l.fromDate, toDate: l.toDate, reason: l.reason, status: l.status,
      adminRemark: l.adminRemark ?? null, reviewedBy: l.reviewedBy ?? null,
      reviewedByName: nameOf(reviewers, l.reviewedBy), createdAt: l.createdAt.toISOString(),
    };
  });
}

router.get("/", authenticate, async (req, res) => {
  const { status, userId } = req.query as Record<string, string>;
  const filter: Record<string, unknown> = {};
  if (status) filter.status = status;
  if (req.user!.role === "admin") {
    if (userId) filter.userId = parseInt(userId, 10);
  } else {
    // Everyone else sees only their own requests, whatever userId they ask for.
    if (userId && parseInt(userId, 10) !== req.user!.userId) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    filter.userId = req.user!.userId;
  }
  const rows = await LeaveRequestModel.find(filter).sort({ createdAt: 1, id: 1 }).lean();
  res.json(await formatLeaves(rows));
});

router.post("/", authenticate, validateBody(createLeaveSchema), async (req, res) => {
  const { type, fromDate, toDate, reason } = req.body;
  const l = (await LeaveRequestModel.create({ userId: req.user!.userId, type, fromDate, toDate, reason, status: "pending" })).toObject();
  await logAudit(req, "leave.create", "leave_request", l.id, { type, fromDate, toDate });
  res.status(201).json((await formatLeaves([l]))[0]);
});

router.get("/:id", authenticate, async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const l = await LeaveRequestModel.findOne({ id }).lean();
  if (!l) { res.status(404).json({ error: "Leave request not found" }); return; }
  if (req.user!.role !== "admin" && l.userId !== req.user!.userId) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  res.json((await formatLeaves([l]))[0]);
});

router.patch("/:id", authenticate, requireRole("admin"), validateBody(reviewLeaveSchema), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  const { status, adminRemark } = req.body;
  const update: Record<string, unknown> = {};
  if (status !== undefined) { update.status = status; update.reviewedBy = req.user!.userId; }
  if (adminRemark !== undefined) update.adminRemark = adminRemark;
  const l = await LeaveRequestModel.findOneAndUpdate({ id }, { $set: update }, { returnDocument: "after", runValidators: true }).lean();
  if (!l) { res.status(404).json({ error: "Leave request not found" }); return; }
  await logAudit(req, "leave.review", "leave_request", l.id, { status, adminRemark });
  res.json((await formatLeaves([l]))[0]);
});

export default router;
