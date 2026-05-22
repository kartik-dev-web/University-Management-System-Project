import { useState } from "react";
import { useGetMyCourses, useListMarks } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const gradeColor: Record<string, string> = {
  O: "bg-green-100 text-green-800",
  "A+": "bg-emerald-100 text-emerald-800",
  A: "bg-blue-100 text-blue-800",
  "B+": "bg-sky-100 text-sky-800",
  B: "bg-yellow-100 text-yellow-800",
  C: "bg-orange-100 text-orange-800",
  F: "bg-red-100 text-red-800",
};

export default function FacultyMarks() {
  const [selectedCourseId, setSelectedCourseId] = useState<number | null>(null);

  const { data: courses, isLoading: coursesLoading } = useGetMyCourses();
  const { data: marks, isLoading: marksLoading } = useListMarks(
    { courseId: selectedCourseId ?? undefined },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    { query: { enabled: !!selectedCourseId } as any }
  );

  const examTypes = ["midterm", "internal", "assignment", "final"];
  const byType = (type: string) => marks?.filter(m => m.examType === type) ?? [];
  const activeTypes = examTypes.filter(t => byType(t).length > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-3xl font-bold tracking-tight">Marks & Grades</h1>
      </div>

      <div className="w-full sm:w-72">
        {coursesLoading ? (
          <Skeleton className="h-10 w-full" />
        ) : (
          <Select onValueChange={v => setSelectedCourseId(parseInt(v))}>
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

      {selectedCourseId && (
        <>
          {marksLoading ? (
            <Skeleton className="h-64 w-full rounded-xl" />
          ) : !marks?.length ? (
            <div className="flex items-center justify-center h-48 text-muted-foreground text-sm">
              No marks recorded for this course yet.
            </div>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>{courses?.find(c => c.id === selectedCourseId)?.name} — Marks Register</CardTitle>
              </CardHeader>
              <CardContent>
                <Tabs defaultValue={activeTypes[0] ?? "midterm"}>
                  <TabsList>
                    {activeTypes.map(t => (
                      <TabsTrigger key={t} value={t} className="capitalize">{t}</TabsTrigger>
                    ))}
                  </TabsList>
                  {activeTypes.map(t => (
                    <TabsContent key={t} value={t}>
                      <div className="rounded-md border mt-4">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>#</TableHead>
                              <TableHead>Student</TableHead>
                              <TableHead>Marks</TableHead>
                              <TableHead>Max</TableHead>
                              <TableHead>Percentage</TableHead>
                              <TableHead>Grade</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {byType(t).map((m, i) => (
                              <TableRow key={m.id}>
                                <TableCell className="text-muted-foreground">{i + 1}</TableCell>
                                <TableCell className="font-medium">{m.studentName}</TableCell>
                                <TableCell>{m.marksObtained}</TableCell>
                                <TableCell>{m.maxMarks}</TableCell>
                                <TableCell>{((m.marksObtained / m.maxMarks) * 100).toFixed(1)}%</TableCell>
                                <TableCell>
                                  <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${gradeColor[m.grade ?? ""] ?? "bg-gray-100 text-gray-800"}`}>
                                    {m.grade ?? "N/A"}
                                  </span>
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </TabsContent>
                  ))}
                </Tabs>
              </CardContent>
            </Card>
          )}
        </>
      )}

      {!selectedCourseId && (
        <div className="flex items-center justify-center h-48 text-muted-foreground text-sm">
          Select a course to view marks.
        </div>
      )}
    </div>
  );
}
