import { useListMarks } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default function AdminMarks() {
  const { data: marks, isLoading } = useListMarks();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-3xl font-bold tracking-tight">Marks Records</h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent Marks</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-12 w-full" />)}
            </div>
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student</TableHead>
                    <TableHead>Course</TableHead>
                    <TableHead>Exam Type</TableHead>
                    <TableHead>Score</TableHead>
                    <TableHead>Grade</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {marks?.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                        No marks records found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    marks?.map((mark) => (
                      <TableRow key={mark.id}>
                        <TableCell>{mark.studentName}</TableCell>
                        <TableCell>{mark.courseName}</TableCell>
                        <TableCell className="capitalize">{mark.examType}</TableCell>
                        <TableCell>{mark.marksObtained} / {mark.maxMarks}</TableCell>
                        <TableCell className="font-semibold">{mark.grade || '-'}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
