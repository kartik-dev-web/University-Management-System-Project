import { useGetHallTicket } from "@workspace/api-client-react";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Printer } from "lucide-react";

export default function StudentHallTicket() {
  const { user } = useAuth();
  const { data: hallTicket, isLoading } = useGetHallTicket();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 print:hidden">
        <h1 className="text-3xl font-bold tracking-tight">Hall Ticket</h1>
        <Button onClick={() => window.print()} disabled={!hallTicket?.entries.length}>
          <Printer className="mr-2 h-4 w-4" />
          Print Hall Ticket
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-2">{[1, 2, 3].map(i => <Skeleton key={i} className="h-16 w-full" />)}</div>
      ) : !hallTicket?.entries.length ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            No exams have been scheduled for your enrolled courses yet.
          </CardContent>
        </Card>
      ) : (
        <Card className="print:border-none print:shadow-none">
          <CardHeader className="text-center border-b space-y-1">
            <div className="text-sm text-muted-foreground">University Portal</div>
            <CardTitle className="text-2xl">Examination Hall Ticket</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6 pt-6">
            <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm border rounded-md p-4">
              <div><span className="text-muted-foreground">Name:</span> <span className="font-medium">{hallTicket.studentName}</span></div>
              <div><span className="text-muted-foreground">Roll Number:</span> <span className="font-medium">{hallTicket.rollNumber ?? "—"}</span></div>
              <div><span className="text-muted-foreground">Department:</span> <span className="font-medium">{hallTicket.departmentName ?? "—"}</span></div>
              <div><span className="text-muted-foreground">Email:</span> <span className="font-medium">{user?.email}</span></div>
            </div>

            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Course</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Time</TableHead>
                    <TableHead>Room</TableHead>
                    <TableHead>Seat</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {hallTicket.entries.map(entry => (
                    <TableRow key={entry.examId}>
                      <TableCell className="font-medium">{entry.courseName} <span className="text-muted-foreground">({entry.courseCode})</span></TableCell>
                      <TableCell className="capitalize">{entry.examType}</TableCell>
                      <TableCell>{new Date(entry.examDate).toLocaleDateString()}</TableCell>
                      <TableCell>{entry.startTime} - {entry.endTime}</TableCell>
                      <TableCell>{entry.room}</TableCell>
                      <TableCell>{entry.seatNumber ?? "Not assigned"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <p className="text-xs text-muted-foreground border-t pt-4">
              Candidates must carry this hall ticket along with a valid photo ID to every examination. Seat numbers not yet assigned will be updated once the seating chart is finalized.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
