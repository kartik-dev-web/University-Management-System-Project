import { useGetAttendanceSummary } from "@workspace/api-client-react";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default function StudentAttendance() {
  const { user } = useAuth();
  const { data: summary, isLoading } = useGetAttendanceSummary(
    { studentId: user?.id },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    { query: { enabled: !!user?.id } as any }
  );

  const getStatusBadge = (pct: number) => {
    if (pct >= 90) return <Badge className="bg-green-100 text-green-800 hover:bg-green-100">Excellent</Badge>;
    if (pct >= 75) return <Badge className="bg-blue-100 text-blue-800 hover:bg-blue-100">Satisfactory</Badge>;
    if (pct >= 60) return <Badge className="bg-yellow-100 text-yellow-800 hover:bg-yellow-100">Low</Badge>;
    return <Badge className="bg-red-100 text-red-800 hover:bg-red-100">Shortage</Badge>;
  };

  const overall = summary && summary.length > 0
    ? Math.round(summary.reduce((s, r) => s + r.percentage, 0) / summary.length)
    : 0;

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">Attendance Report</h1>

      {isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      ) : !summary?.length ? (
        <div className="flex items-center justify-center h-48 text-muted-foreground text-sm">
          No attendance records found.
        </div>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Overall Attendance</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{overall}%</div>
                <Progress value={overall} className="mt-2 h-2" />
                <p className="text-xs text-muted-foreground mt-1">
                  {overall >= 75 ? "Meeting attendance requirements" : "Below required 75% threshold"}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Courses Enrolled</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{summary.length}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">At Risk</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-red-600">{summary.filter(s => s.percentage < 75).length}</div>
                <p className="text-xs text-muted-foreground mt-1">courses below 75%</p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Subject-wise Attendance</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Course</TableHead>
                      <TableHead>Total Classes</TableHead>
                      <TableHead>Present</TableHead>
                      <TableHead>Absent</TableHead>
                      <TableHead>Late</TableHead>
                      <TableHead>Percentage</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {summary.map(row => (
                      <TableRow key={`${row.studentId}-${row.courseId}`}>
                        <TableCell className="font-medium">{row.courseName}</TableCell>
                        <TableCell>{row.totalClasses}</TableCell>
                        <TableCell className="text-green-600 font-medium">{row.present}</TableCell>
                        <TableCell className="text-red-600 font-medium">{row.absent}</TableCell>
                        <TableCell className="text-yellow-600 font-medium">{row.late}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Progress value={row.percentage} className="h-1.5 w-16" />
                            <span className="text-sm font-medium">{row.percentage}%</span>
                          </div>
                        </TableCell>
                        <TableCell>{getStatusBadge(row.percentage)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
