import { useState } from "react";
import { useListRevaluations, useUpdateRevaluation, getListRevaluationsQueryKey, type RevaluationRequest } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { ClipboardCheck } from "lucide-react";

export default function FacultyRevaluations() {
  const { data: requests, isLoading } = useListRevaluations();
  const updateMutation = useUpdateRevaluation();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [reviewing, setReviewing] = useState<RevaluationRequest | null>(null);
  const [updatedMarks, setUpdatedMarks] = useState("");
  const [adminRemark, setAdminRemark] = useState("");

  function openReview(r: RevaluationRequest) {
    setReviewing(r);
    setUpdatedMarks(String(r.originalMarks));
    setAdminRemark("");
  }

  function handleReview(status: "approved" | "rejected") {
    if (!reviewing) return;
    const data: any = { status, adminRemark: adminRemark.trim() || undefined };
    if (status === "approved") {
      const marks = Number(updatedMarks);
      if (Number.isNaN(marks) || marks < 0) {
        toast({ title: "Enter a valid marks value", variant: "destructive" });
        return;
      }
      data.updatedMarks = marks;
    }
    updateMutation.mutate({ id: reviewing.id, data }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListRevaluationsQueryKey() });
        toast({ title: `Revaluation ${status}` });
        setReviewing(null);
      },
      onError: () => toast({ title: "Error reviewing request", variant: "destructive" }),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-3xl font-bold tracking-tight">Revaluation Requests</h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Requests For Your Courses</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">{[1, 2, 3].map(i => <Skeleton key={i} className="h-12 w-full" />)}</div>
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student</TableHead>
                    <TableHead>Course</TableHead>
                    <TableHead>Exam</TableHead>
                    <TableHead>Original</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {requests?.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">No revaluation requests.</TableCell>
                    </TableRow>
                  ) : (
                    requests?.map(r => (
                      <TableRow key={r.id}>
                        <TableCell className="font-medium">{r.studentName}</TableCell>
                        <TableCell>{r.courseName}</TableCell>
                        <TableCell className="capitalize">{r.examType}</TableCell>
                        <TableCell>{r.originalMarks} / {r.maxMarks}</TableCell>
                        <TableCell className="max-w-[200px] truncate" title={r.reason}>{r.reason}</TableCell>
                        <TableCell>
                          <Badge variant={r.status === "approved" ? "default" : r.status === "rejected" ? "destructive" : "secondary"} className="capitalize">
                            {r.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          {r.status === "pending" && (
                            <Button variant="ghost" size="sm" onClick={() => openReview(r)}>
                              <ClipboardCheck className="h-4 w-4 mr-2" />
                              Review
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!reviewing} onOpenChange={open => !open && setReviewing(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Review Revaluation — {reviewing?.studentName}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="text-sm text-muted-foreground border rounded-md p-3">
              <div><span className="font-medium text-foreground">{reviewing?.courseName}</span> · {reviewing?.examType}</div>
              <div className="mt-1">"{reviewing?.reason}"</div>
            </div>
            <div className="space-y-1.5">
              <Label>Updated Marks (out of {reviewing?.maxMarks})</Label>
              <Input type="number" min={0} max={reviewing?.maxMarks} value={updatedMarks} onChange={e => setUpdatedMarks(e.target.value)} />
              <p className="text-xs text-muted-foreground">Only applied if you approve. Leave unchanged to approve with no change in marks.</p>
            </div>
            <div className="space-y-1.5">
              <Label>Remark (optional)</Label>
              <textarea
                className="w-full min-h-[80px] rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
                value={adminRemark}
                onChange={e => setAdminRemark(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" className="text-destructive" onClick={() => handleReview("rejected")} disabled={updateMutation.isPending}>
              Reject
            </Button>
            <Button onClick={() => handleReview("approved")} disabled={updateMutation.isPending}>
              {updateMutation.isPending ? "Saving…" : "Approve"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
