import { useListMarks, type Mark } from "@workspace/api-client-react";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";

const gradeColor: Record<string, string> = {
  O: "bg-green-100 text-green-800",
  "A+": "bg-emerald-100 text-emerald-800",
  A: "bg-blue-100 text-blue-800",
  "B+": "bg-sky-100 text-sky-800",
  B: "bg-yellow-100 text-yellow-800",
  C: "bg-orange-100 text-orange-800",
  F: "bg-red-100 text-red-800",
};

export default function StudentMarks() {
  const { user } = useAuth();
  const { data: marks, isLoading } = useListMarks(
    { studentId: user?.id },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    { query: { enabled: !!user?.id } as any }
  );

  const avgPct = marks?.length
    ? marks.reduce((s, m) => s + (m.marksObtained / m.maxMarks) * 100, 0) / marks.length
    : 0;

  const byCourse = marks
    ? marks.reduce<Record<string, Mark[]>>((acc, m) => {
        const key = m.courseName ?? "Unknown Course";
        if (!acc[key]) acc[key] = [];
        acc[key].push(m);
        return acc;
      }, {})
    : ({} as Record<string, Mark[]>);

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">Marks & Results</h1>

      {isLoading ? (
        <div className="space-y-4">{[1,2,3].map(i => <Skeleton key={i} className="h-48 rounded-xl" />)}</div>
      ) : !marks?.length ? (
        <div className="flex items-center justify-center h-48 text-muted-foreground text-sm">
          No marks recorded yet.
        </div>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Average Score</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{avgPct.toFixed(1)}%</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Exams Taken</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{marks.length}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">CGPA</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{(avgPct / 10).toFixed(2)}</div>
              </CardContent>
            </Card>
          </div>

          {Object.entries(byCourse).map(([courseName, courseMarks]) => (
            <Card key={courseName}>
              <CardHeader>
                <CardTitle className="text-base">{courseName}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Exam Type</TableHead>
                        <TableHead>Marks</TableHead>
                        <TableHead>Max</TableHead>
                        <TableHead>Percentage</TableHead>
                        <TableHead>Grade</TableHead>
                        <TableHead>Remarks</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {courseMarks.map(m => (
                        <TableRow key={m.id}>
                          <TableCell className="capitalize font-medium">{m.examType}</TableCell>
                          <TableCell>{m.marksObtained}</TableCell>
                          <TableCell>{m.maxMarks}</TableCell>
                          <TableCell>{((m.marksObtained / m.maxMarks) * 100).toFixed(1)}%</TableCell>
                          <TableCell>
                            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${gradeColor[m.grade ?? ""] ?? "bg-gray-100 text-gray-800"}`}>
                              {m.grade ?? "N/A"}
                            </span>
                          </TableCell>
                          <TableCell className="text-muted-foreground text-sm">{m.remarks ?? "—"}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          ))}
        </>
      )}
    </div>
  );
}
