import { useState } from "react";
import { useListRevaluations, useCreateRevaluation, useListMarks, getListRevaluationsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Plus } from "lucide-react";

export default function StudentRevaluations() {
  const { data: requests, isLoading } = useListRevaluations();
  const { data: marks } = useListMarks();
  const createMutation = useCreateRevaluation();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [markId, setMarkId] = useState("");
  const [reason, setReason] = useState("");

  const alreadyRequestedMarkIds = new Set((requests ?? []).filter(r => r.status !== "rejected").map(r => r.markId));
  const eligibleMarks = (marks ?? []).filter(m => !alreadyRequestedMarkIds.has(m.id));

  function openCreate() {
    setMarkId("");
    setReason("");
    setDialogOpen(true);
  }

  function handleSave() {
    if (!markId || !reason.trim()) {
      toast({ title: "Select a mark and provide a reason", variant: "destructive" });
      return;
    }
    createMutation.mutate({ data: { markId: parseInt(markId), reason: reason.trim() } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListRevaluationsQueryKey() });
        toast({ title: "Revaluation request submitted" });
        setDialogOpen(false);
      },
      onError: (err: any) => toast({ title: err?.message ?? "Error submitting request", variant: "destructive" }),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-3xl font-bold tracking-tight">Revaluation Requests</h1>
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" />
          Request Revaluation
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>My Requests</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">{[1, 2, 3].map(i => <Skeleton key={i} className="h-12 w-full" />)}</div>
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Course</TableHead>
                    <TableHead>Exam</TableHead>
                    <TableHead>Original</TableHead>
                    <TableHead>Updated</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {requests?.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">No revaluation requests yet.</TableCell>
                    </TableRow>
                  ) : (
                    requests?.map(r => (
                      <TableRow key={r.id}>
                        <TableCell className="font-medium">{r.courseName}</TableCell>
                        <TableCell className="capitalize">{r.examType}</TableCell>
                        <TableCell>{r.originalMarks} / {r.maxMarks}</TableCell>
                        <TableCell>{r.updatedMarks !== null ? `${r.updatedMarks} / ${r.maxMarks}` : "—"}</TableCell>
                        <TableCell className="max-w-[200px] truncate" title={r.reason}>{r.reason}</TableCell>
                        <TableCell>
                          <Badge variant={r.status === "approved" ? "default" : r.status === "rejected" ? "destructive" : "secondary"} className="capitalize">
                            {r.status}
                          </Badge>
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

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Request Revaluation</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Mark <span className="text-destructive">*</span></Label>
              <Select value={markId} onValueChange={setMarkId}>
                <SelectTrigger><SelectValue placeholder="Select a mark to contest" /></SelectTrigger>
                <SelectContent>
                  {eligibleMarks.length === 0 ? (
                    <div className="px-2 py-1.5 text-sm text-muted-foreground">No eligible marks</div>
                  ) : (
                    eligibleMarks.map(m => (
                      <SelectItem key={m.id} value={String(m.id)}>
                        {m.courseName} — {m.examType} ({m.marksObtained}/{m.maxMarks})
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Reason <span className="text-destructive">*</span></Label>
              <textarea
                className="w-full min-h-[100px] rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
                placeholder="Explain why you'd like this mark re-checked..."
                value={reason}
                onChange={e => setReason(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={createMutation.isPending}>
              {createMutation.isPending ? "Submitting…" : "Submit Request"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
