import { useEffect, useState } from "react";
import {
  useGetMyCourses, useGetCourseStudents, useListMarks, useCreateMark, useUpdateMark,
  getListMarksQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const EXAM_TYPES = ["midterm", "internal", "assignment", "final"] as const;

const gradeColor: Record<string, string> = {
  O: "bg-green-100 text-green-800",
  "A+": "bg-emerald-100 text-emerald-800",
  A: "bg-blue-100 text-blue-800",
  "B+": "bg-sky-100 text-sky-800",
  B: "bg-yellow-100 text-yellow-800",
  C: "bg-orange-100 text-orange-800",
  F: "bg-red-100 text-red-800",
};

function computeGrade(pct: number): string {
  if (pct >= 90) return "O";
  if (pct >= 80) return "A+";
  if (pct >= 70) return "A";
  if (pct >= 60) return "B+";
  if (pct >= 50) return "B";
  if (pct >= 40) return "C";
  return "F";
}

export default function FacultyMarks() {
  const [selectedCourseId, setSelectedCourseId] = useState<number | null>(null);
  const [examType, setExamType] = useState<string>("midterm");
  const [defaultMaxMarks, setDefaultMaxMarks] = useState(100);
  const [entries, setEntries] = useState<Record<number, { marksObtained: string; maxMarks: string }>>({});
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: courses, isLoading: coursesLoading } = useGetMyCourses();
  const { data: students, isLoading: studentsLoading } = useGetCourseStudents(selectedCourseId!, {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    query: { enabled: !!selectedCourseId } as any,
  });
  const { data: existingMarks, isLoading: marksLoading } = useListMarks(
    { courseId: selectedCourseId ?? undefined, examType },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    { query: { enabled: !!selectedCourseId } as any }
  );
  const createMutation = useCreateMark();
  const updateMutation = useUpdateMark();

  // Re-seed the editable rows whenever the roster or existing marks for this course+examType change
  useEffect(() => {
    if (!students) return;
    const next: Record<number, { marksObtained: string; maxMarks: string }> = {};
    for (const s of students) {
      const existing = existingMarks?.find(m => m.studentId === s.id);
      next[s.id] = existing
        ? { marksObtained: String(existing.marksObtained), maxMarks: String(existing.maxMarks) }
        : { marksObtained: "", maxMarks: String(defaultMaxMarks) };
    }
    setEntries(next);
    // defaultMaxMarks intentionally excluded — it should only seed new rows, not reset ones already loaded
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [students, existingMarks]);

  function handleSelectCourse(val: string) {
    setSelectedCourseId(parseInt(val));
  }

  function updateEntry(studentId: number, field: "marksObtained" | "maxMarks", value: string) {
    setEntries(prev => ({ ...prev, [studentId]: { ...prev[studentId], [field]: value } }));
  }

  async function handleSaveAll() {
    if (!selectedCourseId || !students?.length) return;
    const toSave = students.filter(s => entries[s.id]?.marksObtained.trim() !== "");
    if (toSave.length === 0) {
      toast({ title: "Enter at least one student's marks before saving", variant: "destructive" });
      return;
    }

    const results = await Promise.allSettled(
      toSave.map(s => {
        const entry = entries[s.id];
        const marksObtained = Number(entry.marksObtained);
        const maxMarks = Number(entry.maxMarks) || defaultMaxMarks;
        const existing = existingMarks?.find(m => m.studentId === s.id);
        if (existing) {
          return updateMutation.mutateAsync({ id: existing.id, data: { marksObtained, maxMarks } });
        }
        return createMutation.mutateAsync({ data: { studentId: s.id, courseId: selectedCourseId, examType: examType as any, marksObtained, maxMarks } });
      })
    );

    const failed = results.filter(r => r.status === "rejected").length;
    queryClient.invalidateQueries({ queryKey: getListMarksQueryKey() });
    if (failed === 0) {
      toast({ title: `Saved marks for ${toSave.length} student${toSave.length === 1 ? "" : "s"}` });
    } else {
      toast({ title: `Saved ${toSave.length - failed}, ${failed} failed`, variant: "destructive" });
    }
  }

  const isSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-3xl font-bold tracking-tight">Marks & Grades</h1>
        {selectedCourseId && students?.length ? (
          <Button onClick={handleSaveAll} disabled={isSaving}>
            {isSaving ? "Saving..." : "Save Marks"}
          </Button>
        ) : null}
      </div>

      <div className="flex flex-col sm:flex-row gap-4">
        <div className="w-full sm:w-64">
          {coursesLoading ? (
            <Skeleton className="h-10 w-full" />
          ) : (
            <Select onValueChange={handleSelectCourse}>
              <SelectTrigger>
                <SelectValue placeholder="Select a course" />
              </SelectTrigger>
              <SelectContent>
                {courses?.map(c => (
                  <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
        <div className="w-full sm:w-48">
          <Select value={examType} onValueChange={setExamType}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {EXAM_TYPES.map(t => (
                <SelectItem key={t} value={t} className="capitalize">{t}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="w-full sm:w-40">
          <input
            type="number"
            min={1}
            value={defaultMaxMarks}
            onChange={e => setDefaultMaxMarks(Number(e.target.value) || 100)}
            placeholder="Max marks"
            className="w-full h-10 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background"
          />
        </div>
      </div>

      {selectedCourseId && (
        <Card>
          <CardHeader>
            <CardTitle className="capitalize">
              {courses?.find(c => c.id === selectedCourseId)?.name} — {examType} marks
            </CardTitle>
          </CardHeader>
          <CardContent>
            {studentsLoading || marksLoading ? (
              <div className="space-y-2">{[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-12 w-full" />)}</div>
            ) : !students?.length ? (
              <p className="text-center text-muted-foreground py-8">No students enrolled in this course.</p>
            ) : (
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>#</TableHead>
                      <TableHead>Student</TableHead>
                      <TableHead>Roll Number</TableHead>
                      <TableHead className="w-32">Marks</TableHead>
                      <TableHead className="w-28">Max</TableHead>
                      <TableHead>Grade</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {students.map((student, idx) => {
                      const entry = entries[student.id] ?? { marksObtained: "", maxMarks: String(defaultMaxMarks) };
                      const obtained = Number(entry.marksObtained);
                      const max = Number(entry.maxMarks);
                      const grade = entry.marksObtained !== "" && max > 0 ? computeGrade((obtained / max) * 100) : null;
                      return (
                        <TableRow key={student.id}>
                          <TableCell className="text-muted-foreground">{idx + 1}</TableCell>
                          <TableCell className="font-medium">{student.name}</TableCell>
                          <TableCell>{student.rollNumber ?? "—"}</TableCell>
                          <TableCell>
                            <input
                              type="number"
                              min={0}
                              value={entry.marksObtained}
                              onChange={e => updateEntry(student.id, "marksObtained", e.target.value)}
                              placeholder="—"
                              className="w-24 h-9 rounded-md border border-input bg-background px-2 py-1 text-sm"
                            />
                          </TableCell>
                          <TableCell>
                            <input
                              type="number"
                              min={1}
                              value={entry.maxMarks}
                              onChange={e => updateEntry(student.id, "maxMarks", e.target.value)}
                              className="w-20 h-9 rounded-md border border-input bg-background px-2 py-1 text-sm"
                            />
                          </TableCell>
                          <TableCell>
                            {grade && (
                              <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${gradeColor[grade] ?? "bg-gray-100 text-gray-800"}`}>
                                {grade}
                              </span>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {!selectedCourseId && (
        <div className="flex items-center justify-center h-48 text-muted-foreground text-sm">
          Select a course to enter marks.
        </div>
      )}
    </div>
  );
}
