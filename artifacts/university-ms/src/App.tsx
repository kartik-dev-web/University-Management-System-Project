import { Switch, Route, Router as WouterRouter, Redirect } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/hooks/use-auth";
import NotFound from "@/pages/not-found";
import Landing from "@/pages/landing";
import Login from "@/pages/login";
import { DashboardLayout } from "@/components/layouts/DashboardLayout";
import {
  LayoutDashboard, Users, BookOpen, Building2, Calendar, ClipboardCheck,
  ClipboardList, Bell, GraduationCap, FileText, FileCheck2, Ticket, ScrollText, RotateCcw
} from "lucide-react";

import AdminDashboard from "@/pages/admin/index";
import AdminStudents from "@/pages/admin/students";
import AdminFaculty from "@/pages/admin/faculty";
import AdminDepartments from "@/pages/admin/departments";
import AdminCourses from "@/pages/admin/courses";
import AdminLeaves from "@/pages/admin/leaves";
import AdminNotices from "@/pages/admin/notices";
import AdminSemesters from "@/pages/admin/semesters";
import AdminAttendance from "@/pages/admin/attendance";
import AdminMarks from "@/pages/admin/marks";
import AdminTimetable from "@/pages/admin/timetable";
import AdminExams from "@/pages/admin/exams";
import AdminRevaluations from "@/pages/admin/revaluations";

import FacultyDashboard from "@/pages/faculty/index";
import FacultyNotices from "@/pages/faculty/notices";
import FacultyLeaves from "@/pages/faculty/leaves";
import FacultyAttendance from "@/pages/faculty/attendance";
import FacultyMarks from "@/pages/faculty/marks";
import FacultyTimetable from "@/pages/faculty/timetable";
import FacultyExams from "@/pages/faculty/exams";
import FacultyRevaluations from "@/pages/faculty/revaluations";

import StudentDashboard from "@/pages/student/index";
import StudentNotices from "@/pages/student/notices";
import StudentLeaves from "@/pages/student/leaves";
import StudentAttendance from "@/pages/student/attendance";
import StudentMarks from "@/pages/student/marks";
import StudentTimetable from "@/pages/student/timetable";
import StudentHallTicket from "@/pages/student/hall-ticket";
import StudentTranscript from "@/pages/student/transcript";
import StudentRevaluations from "@/pages/student/revaluations";


const queryClient = new QueryClient();

function ProtectedRoute({ component: Component, role, layout: navItems }: { component: any, role: string, layout: any }) {
  const { user, isLoading } = useAuth();
  
  if (isLoading) return <div className="min-h-screen flex items-center justify-center">Loading...</div>;
  
  if (!user) {
    return <Redirect to="/login" />;
  }

  if (user.role !== role) {
    return <Redirect to={`/${user.role}`} />;
  }
  
  return (
    <DashboardLayout navItems={navItems}>
      <Component />
    </DashboardLayout>
  );
}

const adminNav = [
  { title: "Dashboard", href: "/admin", icon: LayoutDashboard },
  { title: "Students", href: "/admin/students", icon: GraduationCap },
  { title: "Faculty", href: "/admin/faculty", icon: Users },
  { title: "Departments", href: "/admin/departments", icon: Building2 },
  { title: "Courses", href: "/admin/courses", icon: BookOpen },
  { title: "Semesters", href: "/admin/semesters", icon: Calendar },
  { title: "Attendance", href: "/admin/attendance", icon: ClipboardCheck },
  { title: "Marks", href: "/admin/marks", icon: FileText },
  { title: "Timetable", href: "/admin/timetable", icon: Calendar },
  { title: "Exams", href: "/admin/exams", icon: FileCheck2 },
  { title: "Revaluations", href: "/admin/revaluations", icon: RotateCcw },
  { title: "Notices", href: "/admin/notices", icon: Bell },
  { title: "Leaves", href: "/admin/leaves", icon: ClipboardList },
];

const facultyNav = [
  { title: "Dashboard", href: "/faculty", icon: LayoutDashboard },
  { title: "Attendance", href: "/faculty/attendance", icon: ClipboardCheck },
  { title: "Marks", href: "/faculty/marks", icon: FileText },
  { title: "Timetable", href: "/faculty/timetable", icon: Calendar },
  { title: "Exams", href: "/faculty/exams", icon: FileCheck2 },
  { title: "Revaluations", href: "/faculty/revaluations", icon: RotateCcw },
  { title: "Notices", href: "/faculty/notices", icon: Bell },
  { title: "Leaves", href: "/faculty/leaves", icon: ClipboardList },
];

const studentNav = [
  { title: "Dashboard", href: "/student", icon: LayoutDashboard },
  { title: "Attendance", href: "/student/attendance", icon: ClipboardCheck },
  { title: "Marks", href: "/student/marks", icon: FileText },
  { title: "Timetable", href: "/student/timetable", icon: Calendar },
  { title: "Hall Ticket", href: "/student/hall-ticket", icon: Ticket },
  { title: "Transcript", href: "/student/transcript", icon: ScrollText },
  { title: "Revaluations", href: "/student/revaluations", icon: RotateCcw },
  { title: "Notices", href: "/student/notices", icon: Bell },
  { title: "Leaves", href: "/student/leaves", icon: ClipboardList },
];

// Fallback components
const ComingSoon = () => <div className="p-8 text-center text-muted-foreground">This feature is coming soon!</div>;

function Router() {
  return (
    <Switch>
      <Route path="/" component={Landing} />
      <Route path="/login" component={Login} />
      
      {/* Admin Routes */}
      <Route path="/admin">
        {() => <ProtectedRoute component={AdminDashboard} role="admin" layout={adminNav} />}
      </Route>
      <Route path="/admin/students">
        {() => <ProtectedRoute component={AdminStudents} role="admin" layout={adminNav} />}
      </Route>
      <Route path="/admin/faculty">
        {() => <ProtectedRoute component={AdminFaculty} role="admin" layout={adminNav} />}
      </Route>
      <Route path="/admin/departments">
        {() => <ProtectedRoute component={AdminDepartments} role="admin" layout={adminNav} />}
      </Route>
      <Route path="/admin/courses">
        {() => <ProtectedRoute component={AdminCourses} role="admin" layout={adminNav} />}
      </Route>
      <Route path="/admin/semesters">
        {() => <ProtectedRoute component={AdminSemesters} role="admin" layout={adminNav} />}
      </Route>
      <Route path="/admin/attendance">
        {() => <ProtectedRoute component={AdminAttendance} role="admin" layout={adminNav} />}
      </Route>
      <Route path="/admin/marks">
        {() => <ProtectedRoute component={AdminMarks} role="admin" layout={adminNav} />}
      </Route>
      <Route path="/admin/timetable">
        {() => <ProtectedRoute component={AdminTimetable} role="admin" layout={adminNav} />}
      </Route>
      <Route path="/admin/exams">
        {() => <ProtectedRoute component={AdminExams} role="admin" layout={adminNav} />}
      </Route>
      <Route path="/admin/revaluations">
        {() => <ProtectedRoute component={AdminRevaluations} role="admin" layout={adminNav} />}
      </Route>
      <Route path="/admin/notices">
        {() => <ProtectedRoute component={AdminNotices} role="admin" layout={adminNav} />}
      </Route>
      <Route path="/admin/leaves">
        {() => <ProtectedRoute component={AdminLeaves} role="admin" layout={adminNav} />}
      </Route>

      {/* Faculty Routes */}
      <Route path="/faculty">
        {() => <ProtectedRoute component={FacultyDashboard} role="faculty" layout={facultyNav} />}
      </Route>
      <Route path="/faculty/attendance">
        {() => <ProtectedRoute component={FacultyAttendance} role="faculty" layout={facultyNav} />}
      </Route>
      <Route path="/faculty/marks">
        {() => <ProtectedRoute component={FacultyMarks} role="faculty" layout={facultyNav} />}
      </Route>
      <Route path="/faculty/timetable">
        {() => <ProtectedRoute component={FacultyTimetable} role="faculty" layout={facultyNav} />}
      </Route>
      <Route path="/faculty/exams">
        {() => <ProtectedRoute component={FacultyExams} role="faculty" layout={facultyNav} />}
      </Route>
      <Route path="/faculty/revaluations">
        {() => <ProtectedRoute component={FacultyRevaluations} role="faculty" layout={facultyNav} />}
      </Route>
      <Route path="/faculty/notices">
        {() => <ProtectedRoute component={FacultyNotices} role="faculty" layout={facultyNav} />}
      </Route>
      <Route path="/faculty/leaves">
        {() => <ProtectedRoute component={FacultyLeaves} role="faculty" layout={facultyNav} />}
      </Route>

      {/* Student Routes */}
      <Route path="/student">
        {() => <ProtectedRoute component={StudentDashboard} role="student" layout={studentNav} />}
      </Route>
      <Route path="/student/attendance">
        {() => <ProtectedRoute component={StudentAttendance} role="student" layout={studentNav} />}
      </Route>
      <Route path="/student/marks">
        {() => <ProtectedRoute component={StudentMarks} role="student" layout={studentNav} />}
      </Route>
      <Route path="/student/timetable">
        {() => <ProtectedRoute component={StudentTimetable} role="student" layout={studentNav} />}
      </Route>
      <Route path="/student/hall-ticket">
        {() => <ProtectedRoute component={StudentHallTicket} role="student" layout={studentNav} />}
      </Route>
      <Route path="/student/transcript">
        {() => <ProtectedRoute component={StudentTranscript} role="student" layout={studentNav} />}
      </Route>
      <Route path="/student/revaluations">
        {() => <ProtectedRoute component={StudentRevaluations} role="student" layout={studentNav} />}
      </Route>
      <Route path="/student/notices">
        {() => <ProtectedRoute component={StudentNotices} role="student" layout={studentNav} />}
      </Route>
      <Route path="/student/leaves">
        {() => <ProtectedRoute component={StudentLeaves} role="student" layout={studentNav} />}
      </Route>

      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AuthProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <Router />
          </WouterRouter>
        </AuthProvider>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
