import { useGetResults } from "@workspace/api-client-react";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Printer } from "lucide-react";

export default function StudentTranscript() {
  const { user } = useAuth();
  const { data: results, isLoading } = useGetResults();

  const totalCredits = results?.length ?? 0;
  const overallCgpa = results?.length
    ? parseFloat((results.reduce((s, r) => s + (r.cgpa ?? 0), 0) / results.length).toFixed(2))
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 print:hidden">
        <h1 className="text-3xl font-bold tracking-tight">Academic Transcript</h1>
        <Button onClick={() => window.print()} disabled={!results?.length}>
          <Printer className="mr-2 h-4 w-4" />
          Print Transcript
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-2">{[1, 2, 3].map(i => <Skeleton key={i} className="h-16 w-full" />)}</div>
      ) : !results?.length ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            No marks have been recorded yet.
          </CardContent>
        </Card>
      ) : (
        <Card className="print:border-none print:shadow-none">
          <CardHeader className="text-center border-b space-y-1">
            <div className="text-sm text-muted-foreground">University Portal</div>
            <CardTitle className="text-2xl">Official Academic Transcript</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6 pt-6">
            <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm border rounded-md p-4">
              <div><span className="text-muted-foreground">Name:</span> <span className="font-medium">{user?.name}</span></div>
              <div><span className="text-muted-foreground">Roll Number:</span> <span className="font-medium">{user?.rollNumber ?? "—"}</span></div>
              <div><span className="text-muted-foreground">Department:</span> <span className="font-medium">{user?.departmentName ?? "—"}</span></div>
              <div><span className="text-muted-foreground">Overall CGPA:</span> <span className="font-medium">{overallCgpa.toFixed(2)}</span></div>
            </div>

            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Course</TableHead>
                    <TableHead>Total Marks</TableHead>
                    <TableHead>Percentage</TableHead>
                    <TableHead>Grade</TableHead>
                    <TableHead>CGPA</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {results.map(r => (
                    <TableRow key={r.courseId}>
                      <TableCell className="font-medium">{r.courseName}</TableCell>
                      <TableCell>{r.totalMarks} / {r.maxTotalMarks}</TableCell>
                      <TableCell>{r.percentage.toFixed(1)}%</TableCell>
                      <TableCell className="font-semibold">{r.grade}</TableCell>
                      <TableCell>{r.cgpa ?? "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                <tfoot>
                  <TableRow className="font-semibold bg-muted/40">
                    <TableCell colSpan={4}>Overall CGPA ({totalCredits} course{totalCredits === 1 ? "" : "s"})</TableCell>
                    <TableCell>{overallCgpa.toFixed(2)}</TableCell>
                  </TableRow>
                </tfoot>
              </Table>
            </div>

            <p className="text-xs text-muted-foreground border-t pt-4">
              This is a system-generated transcript for internal academic tracking. Contact the examination cell for an official sealed copy.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
