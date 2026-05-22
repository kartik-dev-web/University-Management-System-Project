import { Link } from "wouter";
import { Button } from "@/components/ui/button";

export default function Landing() {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <header className="h-16 border-b border-border flex items-center px-6 md:px-12 bg-card">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 bg-primary rounded-md flex items-center justify-center text-primary-foreground font-bold text-xl">
            U
          </div>
          <span className="font-semibold text-lg tracking-tight">University Portal</span>
        </div>
        <div className="ml-auto">
          <Link href="/login">
            <Button>Sign In</Button>
          </Link>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center p-6 md:p-12 text-center">
        <div className="max-w-3xl space-y-8">
          <h1 className="text-5xl md:text-7xl font-extrabold tracking-tight text-primary">
            Academic Excellence, <br/> Organized.
          </h1>
          <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
            A comprehensive unified management system for administrators, faculty, and students.
          </p>
          
          <div className="pt-8 grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-6 rounded-xl border border-border bg-card text-left space-y-2 shadow-sm">
              <h3 className="font-semibold text-lg">For Administrators</h3>
              <p className="text-sm text-muted-foreground">Manage departments, courses, users, and overall university operations seamlessly.</p>
            </div>
            <div className="p-6 rounded-xl border border-border bg-card text-left space-y-2 shadow-sm">
              <h3 className="font-semibold text-lg">For Faculty</h3>
              <p className="text-sm text-muted-foreground">Track attendance, manage marks, and communicate with students efficiently.</p>
            </div>
            <div className="p-6 rounded-xl border border-border bg-card text-left space-y-2 shadow-sm">
              <h3 className="font-semibold text-lg">For Students</h3>
              <p className="text-sm text-muted-foreground">Access timetables, check grades, and stay updated with university notices.</p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
