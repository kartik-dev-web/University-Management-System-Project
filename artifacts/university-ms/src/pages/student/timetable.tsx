import { useListTimetable, useGetMyCourses } from "@workspace/api-client-react";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Clock, MapPin, BookOpen, User } from "lucide-react";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DAY_COLORS: Record<string, string> = {
  Monday: "bg-blue-50 border-blue-200",
  Tuesday: "bg-purple-50 border-purple-200",
  Wednesday: "bg-green-50 border-green-200",
  Thursday: "bg-orange-50 border-orange-200",
  Friday: "bg-pink-50 border-pink-200",
  Saturday: "bg-gray-50 border-gray-200",
};

export default function StudentTimetable() {
  const { user } = useAuth();
  const { data: myCourses, isLoading: coursesLoading } = useGetMyCourses();
  const courseIds = myCourses?.map(c => c.id) ?? [];

  const { data: timetable, isLoading: ttLoading } = useListTimetable(
    {},
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    { query: { enabled: courseIds.length > 0 } as any }
  );

  const myTimetable = timetable?.filter(t => courseIds.includes(t.courseId)) ?? [];
  const byDay = (day: string) => myTimetable.filter(t => t.dayOfWeek === day);
  const activeDays = DAYS.filter(d => byDay(d).length > 0);
  const isLoading = coursesLoading || ttLoading;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-3xl font-bold tracking-tight">My Timetable</h1>
        {myTimetable.length > 0 && (
          <Badge variant="secondary">{myTimetable.length} class{myTimetable.length !== 1 ? "es" : ""} / week</Badge>
        )}
      </div>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1,2,3,4,5,6].map(i => <Skeleton key={i} className="h-48 rounded-xl" />)}
        </div>
      ) : !myTimetable.length ? (
        <div className="flex items-center justify-center h-48 text-muted-foreground text-sm">
          No classes scheduled.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {activeDays.map(day => (
            <Card key={day} className={`border ${DAY_COLORS[day] ?? ""}`}>
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-semibold">{day}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {byDay(day)
                  .sort((a, b) => a.startTime.localeCompare(b.startTime))
                  .map(entry => (
                    <div key={entry.id} className="rounded-lg bg-background p-3 border space-y-1.5">
                      <div className="flex items-center gap-1.5 font-medium text-sm">
                        <BookOpen className="h-3.5 w-3.5 text-primary" />
                        {entry.courseName}
                      </div>
                      <div className="text-xs text-muted-foreground font-mono">{entry.courseCode}</div>
                      <div className="flex items-center gap-1 text-xs text-muted-foreground">
                        <User className="h-3 w-3" />
                        {entry.facultyName}
                      </div>
                      <div className="flex items-center gap-3 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {entry.startTime} – {entry.endTime}
                        </span>
                        <span className="flex items-center gap-1">
                          <MapPin className="h-3 w-3" />
                          {entry.room}
                        </span>
                      </div>
                    </div>
                  ))}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
