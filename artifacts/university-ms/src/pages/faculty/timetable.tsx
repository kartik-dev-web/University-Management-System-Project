import { useListTimetable, type TimetableEntry } from "@workspace/api-client-react";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { MapPin, BookOpen } from "lucide-react";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const DEPT_COLORS: Record<string, string> = {
  "Computer Science": "bg-blue-100 border-l-4 border-l-blue-500 text-blue-900",
  "Electronics Engineering": "bg-purple-100 border-l-4 border-l-purple-500 text-purple-900",
  "Mechanical Engineering": "bg-orange-100 border-l-4 border-l-orange-500 text-orange-900",
  "Civil Engineering": "bg-green-100 border-l-4 border-l-green-500 text-green-900",
  "Business Administration": "bg-rose-100 border-l-4 border-l-rose-500 text-rose-900",
};
const DEFAULT_COLOR = "bg-gray-100 border-l-4 border-l-gray-400 text-gray-900";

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

export default function FacultyTimetable() {
  const { user } = useAuth();
  const { data: timetable, isLoading } = useListTimetable(
    { facultyId: user?.id } as any,
    { query: { enabled: !!user?.id } as any }
  );

  const timeSlots = getTimeSlots(timetable ?? []);

  function cellEntry(day: string, start: string) {
    return timetable?.find(e => e.dayOfWeek === day && e.startTime === start) ?? null;
  }

  const totalClasses = timetable?.length ?? 0;
  const activeDays = DAYS.filter(d => timetable?.some(e => e.dayOfWeek === d));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">My Timetable</h1>
          <p className="text-sm text-muted-foreground mt-1">Your weekly class schedule</p>
        </div>
        <div className="flex gap-2">
          {totalClasses > 0 && (
            <Badge variant="secondary">{totalClasses} class{totalClasses !== 1 ? "es" : ""} / week</Badge>
          )}
          {activeDays.length > 0 && (
            <Badge variant="outline">{activeDays.length} day{activeDays.length !== 1 ? "s" : ""}</Badge>
          )}
        </div>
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
              No classes scheduled for you this week.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead className="w-32 font-semibold text-center border-r">Time Slot</TableHead>
                    {DAYS.map(d => (
                      <TableHead key={d} className="text-center font-semibold min-w-[140px]">
                        <span>{d}</span>
                        {activeDays.includes(d) && (
                          <span className="ml-1.5 inline-block w-1.5 h-1.5 rounded-full bg-primary align-middle" />
                        )}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {timeSlots.map(({ start, end }) => (
                    <TableRow key={start} className="align-top">
                      <TableCell className="border-r bg-muted/30 text-center text-xs py-3">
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
                              <div className={`rounded-md p-2.5 text-xs space-y-1.5 ${colorClass}`}>
                                <div className="font-semibold leading-tight flex items-center gap-1">
                                  <BookOpen className="h-3 w-3 shrink-0" />
                                  {entry.courseName}
                                </div>
                                <div className="font-mono text-[11px] opacity-70">{entry.courseCode}</div>
                                <div className="flex items-center gap-1 opacity-80">
                                  <MapPin className="h-2.5 w-2.5" />
                                  {entry.room}
                                </div>
                              </div>
                            ) : (
                              <div className="min-h-[72px] rounded-md bg-muted/20 border border-dashed border-border/40" />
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
    </div>
  );
}
