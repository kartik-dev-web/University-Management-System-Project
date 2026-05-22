import React, { useState } from "react";
import { useGetMyCourses, useGetCourseStudents, useMarkAttendance, useListAttendance, getListAttendanceQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CheckCircle, XCircle, Clock } from "lucide-react";

type AttendanceStatus = "present" | "absent" | "late";

export default function FacultyAttendance() {
  const [selectedCourseId, setSelectedCourseId] = useState<number | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(() => new Date().toISOString().split("T")[0]);
  const [records, setRecords] = useState<Record<number, AttendanceStatus>>({});
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: courses, isLoading: coursesLoading } = useGetMyCourses();
  const { data: students, isLoading: studentsLoading } = useGetCourseStudents(selectedCourseId!, {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    query: { enabled: !!selectedCourseId } as any,
  });
  const { data: existingAttendance } = useListAttendance(
    { courseId: selectedCourseId ?? undefined, date: selectedDate },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    { query: { enabled: !!selectedCourseId } as any }
  );
  const markMutation = useMarkAttendance();

  const handleSelectCourse = (val: string) => {
    setSelectedCourseId(parseInt(val));
    setRecords({});
  };

  const handleToggle = (studentId: number, status: AttendanceStatus) => {
    setRecords(prev => ({ ...prev, [studentId]: status }));
  };

  const getStatus = (studentId: number): AttendanceStatus => {
    if (records[studentId]) return records[studentId];
    const existing = existingAttendance?.find(a => a.studentId === studentId);
    return (existing?.status as AttendanceStatus) ?? "present";
  };

  const handleSave = () => {
    if (!selectedCourseId || !students?.length) return;
    const attendanceRecords = students.map(s => ({ studentId: s.id, status: getStatus(s.id) }));
    markMutation.mutate(
      { data: { courseId: selectedCourseId, date: selectedDate, records: attendanceRecords } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListAttendanceQueryKey() });
          toast({ title: "Attendance saved successfully" });
          setRecords({});
        },
        onError: () => toast({ title: "Error saving attendance", variant: "destructive" }),
      }
    );
  };

  const statusConfig: Record<AttendanceStatus, { label: string; color: string; icon: React.ReactElement }> = {
    present: { label: "Present", color: "text-green-600 bg-green-50 border-green-200", icon: <CheckCircle className="h-4 w-4" /> },
    absent: { label: "Absent", color: "text-red-600 bg-red-50 border-red-200", icon: <XCircle className="h-4 w-4" /> },
    late: { label: "Late", color: "text-yellow-600 bg-yellow-50 border-yellow-200", icon: <Clock className="h-4 w-4" /> },
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-3xl font-bold tracking-tight">Mark Attendance</h1>
        {selectedCourseId && students?.length ? (
          <Button onClick={handleSave} disabled={markMutation.isPending}>
            {markMutation.isPending ? "Saving..." : "Save Attendance"}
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
        <input
          type="date"
          value={selectedDate}
          onChange={e => setSelectedDate(e.target.value)}
          className="h-10 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background"
        />
      </div>

      {selectedCourseId && (
        <Card>
          <CardHeader>
            <CardTitle>
              {courses?.find(c => c.id === selectedCourseId)?.name} — {new Date(selectedDate + "T00:00:00").toLocaleDateString("en-IN", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {studentsLoading ? (
              <div className="space-y-2">{[1,2,3,4,5].map(i => <Skeleton key={i} className="h-12 w-full" />)}</div>
            ) : !students?.length ? (
              <p className="text-center text-muted-foreground py-8">No students enrolled in this course.</p>
            ) : (
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>#</TableHead>
                      <TableHead>Student Name</TableHead>
                      <TableHead>Roll Number</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {students.map((student, idx) => {
                      const status = getStatus(student.id);
                      return (
                        <TableRow key={student.id}>
                          <TableCell className="text-muted-foreground">{idx + 1}</TableCell>
                          <TableCell className="font-medium">{student.name}</TableCell>
                          <TableCell>{student.rollNumber ?? "—"}</TableCell>
                          <TableCell>
                            <div className="flex gap-2">
                              {(["present", "absent", "late"] as AttendanceStatus[]).map(s => (
                                <button
                                  key={s}
                                  onClick={() => handleToggle(student.id, s)}
                                  className={`flex items-center gap-1 px-2 py-1 rounded-md border text-xs font-medium transition-all ${status === s ? statusConfig[s].color : "text-muted-foreground bg-muted border-transparent hover:border-border"}`}
                                >
                                  {status === s && statusConfig[s].icon}
                                  {statusConfig[s].label}
                                </button>
                              ))}
                            </div>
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
          Select a course to mark attendance.
        </div>
      )}
    </div>
  );
}
