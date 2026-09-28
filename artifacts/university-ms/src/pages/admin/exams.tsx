import { useState } from "react";
import {
  useListExams, useCreateExam, useUpdateExam, useDeleteExam, useGenerateSeating, useGetSeating,
  useListCourses, useListSemesters, getListExamsQueryKey, getGetSeatingQueryKey, type Exam,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Plus, Trash2, Edit, Armchair } from "lucide-react";

const EXAM_TYPES = ["midterm", "internal", "assignment", "final"] as const;

const BLANK = { courseId: "", semesterId: "", examType: "midterm", examDate: "", startTime: "", endTime: "", room: "", maxMarks: "100" };

export default function AdminExams() {
  const { data: exams, isLoading } = useListExams();
  const { data: courses } = useListCourses();
  const { data: semesters } = useListSemesters();
  const createMutation = useCreateExam();
  const updateMutation = useUpdateExam();
  const deleteMutation = useDeleteExam();
  const seatingMutation = useGenerateSeating();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Exam | null>(null);
  const [form, setForm] = useState(BLANK);
  const [seatingExamId, setSeatingExamId] = useState<number | null>(null);

  const { data: seating, isLoading: seatingLoading } = useGetSeating(seatingExamId!, {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    query: { enabled: !!seatingExamId } as any,
  });

  function openCreate() {
    setEditing(null);
    setForm(BLANK);
    setDialogOpen(true);
  }

  function openEdit(e: Exam) {
    setEditing(e);
    setForm({
      courseId: String(e.courseId), semesterId: e.semesterId ? String(e.semesterId) : "",
      examType: e.examType, examDate: e.examDate, startTime: e.startTime, endTime: e.endTime,
      room: e.room, maxMarks: String(e.maxMarks),
    });
    setDialogOpen(true);
  }

  function handleSave() {
    if (!form.courseId || !form.examDate || !form.startTime || !form.endTime || !form.room) {
      toast({ title: "All fields except semester are required", variant: "destructive" });
      return;
    }
    const data = {
      courseId: parseInt(form.courseId),
      semesterId: form.semesterId ? parseInt(form.semesterId) : null,
      examType: form.examType as any,
      examDate: form.examDate,
      startTime: form.startTime,
      endTime: form.endTime,
      room: form.room,
      maxMarks: Number(form.maxMarks) || 100,
    };
    const onSettled = {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListExamsQueryKey() });
        toast({ title: editing ? "Exam updated" : "Exam scheduled" });
        setDialogOpen(false);
      },
      onError: (err: any) => toast({ title: err?.message ?? "Error saving exam", variant: "destructive" }),
    };
    if (editing) {
      updateMutation.mutate({ id: editing.id, data }, onSettled);
    } else {
      createMutation.mutate({ data }, onSettled);
    }
  }

  function handleDelete(id: number) {
    if (!confirm("Delete this exam? Any generated seating will also be removed.")) return;
    deleteMutation.mutate({ id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListExamsQueryKey() });
        toast({ title: "Exam deleted" });
      },
      onError: () => toast({ title: "Error deleting exam", variant: "destructive" }),
    });
  }

  function handleGenerateSeating(id: number) {
    seatingMutation.mutate({ id }, {
      onSuccess: (rows) => {
        toast({ title: `Generated ${rows.length} seat assignment${rows.length === 1 ? "" : "s"}` });
        setSeatingExamId(id);
        queryClient.invalidateQueries({ queryKey: getGetSeatingQueryKey(id) });
      },
      onError: () => toast({ title: "Error generating seating", variant: "destructive" }),
    });
  }

  const isSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-3xl font-bold tracking-tight">Exam Schedule</h1>
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" />
          Schedule Exam
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Scheduled Exams</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">{[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-12 w-full" />)}</div>
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Course</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Time</TableHead>
                    <TableHead>Room</TableHead>
                    <TableHead>Max</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {exams?.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">No exams scheduled.</TableCell>
                    </TableRow>
                  ) : (
                    exams?.map(e => (
                      <TableRow key={e.id}>
                        <TableCell className="font-medium">{e.courseName} <span className="text-muted-foreground">({e.courseCode})</span></TableCell>
                        <TableCell><Badge variant="outline" className="capitalize">{e.examType}</Badge></TableCell>
                        <TableCell>{new Date(e.examDate).toLocaleDateString()}</TableCell>
                        <TableCell>{e.startTime} - {e.endTime}</TableCell>
                        <TableCell>{e.room}</TableCell>
                        <TableCell>{e.maxMarks}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button variant="ghost" size="icon" className="h-8 w-8" title="Generate/view seating" onClick={() => handleGenerateSeating(e.id)} disabled={seatingMutation.isPending}>
                              <Armchair className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(e)}>
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => handleDelete(e.id)}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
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

      {seatingExamId && (
        <Card>
          <CardHeader>
            <CardTitle>Seating Chart — {exams?.find(e => e.id === seatingExamId)?.courseName}</CardTitle>
          </CardHeader>
          <CardContent>
            {seatingLoading ? (
              <div className="space-y-2">{[1, 2, 3].map(i => <Skeleton key={i} className="h-10 w-full" />)}</div>
            ) : !seating?.length ? (
              <p className="text-center text-muted-foreground py-6">No seating generated yet.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {seating.map(s => (
                  <div key={s.id} className="rounded-md border p-2 text-sm">
                    <div className="font-semibold">Seat {s.seatNumber}</div>
                    <div className="text-muted-foreground truncate">{s.studentName}</div>
                    <div className="text-xs text-muted-foreground truncate">{s.courseName}</div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Exam" : "Schedule Exam"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Course <span className="text-destructive">*</span></Label>
              <Select value={form.courseId} onValueChange={v => setForm(f => ({ ...f, courseId: v }))}>
                <SelectTrigger><SelectValue placeholder="Select course" /></SelectTrigger>
                <SelectContent>
                  {courses?.map(c => <SelectItem key={c.id} value={String(c.id)}>{c.code} — {c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Exam Type <span className="text-destructive">*</span></Label>
                <Select value={form.examType} onValueChange={v => setForm(f => ({ ...f, examType: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {EXAM_TYPES.map(t => <SelectItem key={t} value={t} className="capitalize">{t}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Semester</Label>
                <Select value={form.semesterId || "none"} onValueChange={v => setForm(f => ({ ...f, semesterId: v === "none" ? "" : v }))}>
                  <SelectTrigger><SelectValue placeholder="Optional" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">— None —</SelectItem>
                    {semesters?.map(s => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Exam Date <span className="text-destructive">*</span></Label>
              <input
                type="date"
                value={form.examDate}
                onChange={e => setForm(f => ({ ...f, examDate: e.target.value }))}
                className="w-full h-10 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Start Time <span className="text-destructive">*</span></Label>
                <input type="time" value={form.startTime} onChange={e => setForm(f => ({ ...f, startTime: e.target.value }))} className="w-full h-10 rounded-md border border-input bg-background px-3 py-2 text-sm" />
              </div>
              <div className="space-y-1.5">
                <Label>End Time <span className="text-destructive">*</span></Label>
                <input type="time" value={form.endTime} onChange={e => setForm(f => ({ ...f, endTime: e.target.value }))} className="w-full h-10 rounded-md border border-input bg-background px-3 py-2 text-sm" />
              </div>
              <div className="space-y-1.5">
                <Label>Max Marks</Label>
                <Input type="number" min={1} value={form.maxMarks} onChange={e => setForm(f => ({ ...f, maxMarks: e.target.value }))} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Room <span className="text-destructive">*</span></Label>
              <Input placeholder="e.g. Hall A" value={form.room} onChange={e => setForm(f => ({ ...f, room: e.target.value }))} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={isSaving}>
              {isSaving ? "Saving…" : editing ? "Update" : "Schedule Exam"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
