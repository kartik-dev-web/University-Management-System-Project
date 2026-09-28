import { useState } from "react";
import {
  useListTimetable, useListCourses, useListUsers,
  useCreateTimetableEntry, useUpdateTimetableEntry, useDeleteTimetableEntry,
  getListTimetableQueryKey, type TimetableEntry,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { Plus, Edit, Trash2, MapPin, BookOpen } from "lucide-react";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DAY_LABELS: Record<string, string> = {
  Monday: "Mon", Tuesday: "Tue", Wednesday: "Wed",
  Thursday: "Thu", Friday: "Fri", Saturday: "Sat",
};

function timeToMinutes(t: string) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
}

function formatTime(t: string) {
  const [h, m] = t.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  const displayH = h > 12 ? h - 12 : h === 0 ? 12 : h;
  return `${displayH}:${String(m).padStart(2, "0")} ${suffix}`;
}

function getTimeSlots(entries: TimetableEntry[]) {
  const slotMap = new Map<string, string>();
  entries.forEach(e => slotMap.set(e.startTime, e.endTime));
  return Array.from(slotMap.entries())
    .sort(([a], [b]) => timeToMinutes(a) - timeToMinutes(b))
    .map(([start, end]) => ({ start, end }));
}

const DEPT_COLORS: Record<string, string> = {
  "Computer Science": "bg-blue-100 border-l-4 border-l-blue-500 text-blue-900",
  "Electronics Engineering": "bg-purple-100 border-l-4 border-l-purple-500 text-purple-900",
  "Mechanical Engineering": "bg-orange-100 border-l-4 border-l-orange-500 text-orange-900",
  "Civil Engineering": "bg-green-100 border-l-4 border-l-green-500 text-green-900",
  "Business Administration": "bg-rose-100 border-l-4 border-l-rose-500 text-rose-900",
};
const DEFAULT_COLOR = "bg-gray-100 border-l-4 border-l-gray-400 text-gray-900";

const BLANK_FORM = { courseId: "", facultyId: "", dayOfWeek: "", startTime: "", endTime: "", room: "" };

export default function AdminTimetable() {
  const { data: timetable, isLoading } = useListTimetable();
  const { data: courses } = useListCourses();
  const { data: facultyData } = useListUsers({ role: "faculty" } as any);
  const createMutation = useCreateTimetableEntry();
  const updateMutation = useUpdateTimetableEntry();
  const deleteMutation = useDeleteTimetableEntry();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<TimetableEntry | null>(null);
  const [form, setForm] = useState(BLANK_FORM);

  const timeSlots = getTimeSlots(timetable ?? []);

  function cellEntry(day: string, start: string) {
    return timetable?.find(e => e.dayOfWeek === day && e.startTime === start) ?? null;
  }

  function openCreate() {
    setEditing(null);
    setForm(BLANK_FORM);
    setDialogOpen(true);
  }

  function openEdit(entry: TimetableEntry) {
    setEditing(entry);
    setForm({
      courseId: String(entry.courseId),
      facultyId: String(entry.facultyId),
      dayOfWeek: entry.dayOfWeek,
      startTime: entry.startTime,
      endTime: entry.endTime,
      room: entry.room,
    });
    setDialogOpen(true);
  }

  function handleDelete(id: number) {
    if (!confirm("Delete this timetable entry?")) return;
    deleteMutation.mutate({ id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListTimetableQueryKey() });
        toast({ title: "Entry deleted" });
      },
      onError: () => toast({ title: "Error deleting entry", variant: "destructive" }),
    });
  }

  function handleSave() {
    if (!form.courseId || !form.facultyId || !form.dayOfWeek || !form.startTime || !form.endTime || !form.room) {
      toast({ title: "All fields are required", variant: "destructive" }); return;
    }
    const data = {
      courseId: parseInt(form.courseId),
      facultyId: parseInt(form.facultyId),
      dayOfWeek: form.dayOfWeek as any,
      startTime: form.startTime,
      endTime: form.endTime,
      room: form.room,
    };
    if (editing) {
      updateMutation.mutate({ id: editing.id, data }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListTimetableQueryKey() });
          toast({ title: "Entry updated" });
          setDialogOpen(false);
        },
        onError: () => toast({ title: "Error updating entry", variant: "destructive" }),
      });
    } else {
      createMutation.mutate({ data }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListTimetableQueryKey() });
          toast({ title: "Entry created" });
          setDialogOpen(false);
        },
        onError: () => toast({ title: "Error creating entry", variant: "destructive" }),
      });
    }
  }

  const isSaving = createMutation.isPending || updateMutation.isPending;
  const facultyList = (facultyData as any)?.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Timetable</h1>
          <p className="text-sm text-muted-foreground mt-1">Weekly schedule across all departments</p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" />
          Add Entry
        </Button>
      </div>

      <div className="flex flex-wrap gap-2 text-xs">
        {Object.entries(DEPT_COLORS).map(([dept, cls]) => (
          <span key={dept} className={`px-2 py-1 rounded font-medium ${cls}`}>{dept}</span>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Weekly Schedule</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-2">
              {[1, 2, 3].map(i => <Skeleton key={i} className="h-16 w-full" />)}
            </div>
          ) : !timetable?.length ? (
            <div className="flex items-center justify-center h-32 text-muted-foreground text-sm">
              No timetable entries yet. Click "Add Entry" to get started.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead className="w-32 font-semibold text-center border-r">Time</TableHead>
                    {DAYS.map(d => (
                      <TableHead key={d} className="text-center font-semibold min-w-[140px]">{d}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {timeSlots.map(({ start, end }) => (
                    <TableRow key={start} className="align-top">
                      <TableCell className="border-r bg-muted/30 text-center text-xs font-medium py-3">
                        <div className="font-semibold text-foreground">{formatTime(start)}</div>
                        <div className="text-muted-foreground">to {formatTime(end)}</div>
                      </TableCell>
                      {DAYS.map(day => {
                        const entry = cellEntry(day, start);
                        const colorClass = entry?.departmentName
                          ? (DEPT_COLORS[entry.departmentName] ?? DEFAULT_COLOR)
                          : "";
                        return (
                          <TableCell key={day} className="p-1.5 align-top">
                            {entry ? (
                              <div className={`rounded-md p-2 text-xs space-y-1 ${colorClass}`}>
                                <div className="font-semibold leading-tight flex items-center gap-1">
                                  <BookOpen className="h-3 w-3 shrink-0" />
                                  {entry.courseName}
                                </div>
                                <div className="text-[11px] opacity-70 font-mono">{entry.courseCode}</div>
                                <div className="flex items-center gap-1 opacity-80">
                                  <MapPin className="h-2.5 w-2.5" />
                                  {entry.room}
                                </div>
                                <div className="opacity-70 truncate">{entry.facultyName}</div>
                                <div className="flex gap-1 pt-0.5">
                                  <button
                                    onClick={() => openEdit(entry)}
                                    className="p-0.5 rounded hover:bg-black/10 transition-colors"
                                    title="Edit"
                                  >
                                    <Edit className="h-3 w-3" />
                                  </button>
                                  <button
                                    onClick={() => handleDelete(entry.id)}
                                    className="p-0.5 rounded hover:bg-black/10 transition-colors"
                                    title="Delete"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="h-full min-h-[80px] rounded-md border border-dashed border-border/50 flex items-center justify-center">
                                <button
                                  onClick={() => {
                                    setForm({ ...BLANK_FORM, dayOfWeek: day, startTime: start, endTime: end });
                                    setEditing(null);
                                    setDialogOpen(true);
                                  }}
                                  className="text-muted-foreground/40 hover:text-muted-foreground transition-colors"
                                  title={`Add class on ${day} at ${formatTime(start)}`}
                                >
                                  <Plus className="h-4 w-4" />
                                </button>
                              </div>
                            )}
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Timetable Entry" : "Add Timetable Entry"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Course</Label>
              <Select value={form.courseId} onValueChange={v => setForm(f => ({ ...f, courseId: v }))}>
                <SelectTrigger><SelectValue placeholder="Select course" /></SelectTrigger>
                <SelectContent>
                  {courses?.map(c => (
                    <SelectItem key={c.id} value={String(c.id)}>{c.code} — {c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Faculty</Label>
              <Select value={form.facultyId} onValueChange={v => setForm(f => ({ ...f, facultyId: v }))}>
                <SelectTrigger><SelectValue placeholder="Select faculty" /></SelectTrigger>
                <SelectContent>
                  {facultyList.map((u: any) => (
                    <SelectItem key={u.id} value={String(u.id)}>{u.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Day of Week</Label>
              <Select value={form.dayOfWeek} onValueChange={v => setForm(f => ({ ...f, dayOfWeek: v }))}>
                <SelectTrigger><SelectValue placeholder="Select day" /></SelectTrigger>
                <SelectContent>
                  {DAYS.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Start Time</Label>
                <Input type="time" value={form.startTime} onChange={e => setForm(f => ({ ...f, startTime: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>End Time</Label>
                <Input type="time" value={form.endTime} onChange={e => setForm(f => ({ ...f, endTime: e.target.value }))} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Room</Label>
              <Input placeholder="e.g. CS-101" value={form.room} onChange={e => setForm(f => ({ ...f, room: e.target.value }))} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={isSaving}>
              {isSaving ? "Saving…" : editing ? "Update" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
