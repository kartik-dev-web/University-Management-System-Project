import { useListExams, useGetMyCourses } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";

export default function FacultyExams() {
  const { data: exams, isLoading } = useListExams();
  const { data: myCourses } = useGetMyCourses();

  const myCourseIds = new Set((myCourses ?? []).map(c => c.id));
  const myExams = (exams ?? []).filter(e => myCourseIds.has(e.courseId));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-3xl font-bold tracking-tight">Exam Schedule</h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Your Courses' Exams</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">{[1, 2, 3].map(i => <Skeleton key={i} className="h-12 w-full" />)}</div>
          ) : myExams.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">No exams scheduled for your courses yet.</p>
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
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {myExams.map(e => (
                    <TableRow key={e.id}>
                      <TableCell className="font-medium">{e.courseName} <span className="text-muted-foreground">({e.courseCode})</span></TableCell>
                      <TableCell><Badge variant="outline" className="capitalize">{e.examType}</Badge></TableCell>
                      <TableCell>{new Date(e.examDate).toLocaleDateString()}</TableCell>
                      <TableCell>{e.startTime} - {e.endTime}</TableCell>
                      <TableCell>{e.room}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
