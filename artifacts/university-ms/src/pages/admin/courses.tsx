import { useState } from "react";
import {
  useListCourses, useCreateCourse, useUpdateCourse, useDeleteCourse,
  useListDepartments, useListSemesters, useListUsers,
  getListCoursesQueryKey, type Course,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Plus, Search, Trash2, Edit } from "lucide-react";

const BLANK = { name: "", code: "", credits: "3", departmentId: "", semesterId: "", facultyId: "", description: "" };

export default function AdminCourses() {
  const [search, setSearch] = useState("");
  const { data: courses, isLoading } = useListCourses({ search });
  const { data: departments } = useListDepartments();
  const { data: semesters } = useListSemesters();
  const { data: facultyData } = useListUsers({ role: "faculty" } as any);
  const createMutation = useCreateCourse();
  const updateMutation = useUpdateCourse();
  const deleteMutation = useDeleteCourse();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Course | null>(null);
  const [form, setForm] = useState(BLANK);

  const facultyList = (facultyData as any)?.data ?? [];

  function openCreate() {
    setEditing(null);
    setForm(BLANK);
    setDialogOpen(true);
  }

  function openEdit(course: Course) {
    setEditing(course);
    setForm({
      name: course.name,
      code: course.code,
      credits: String(course.credits),
      departmentId: course.departmentId ? String(course.departmentId) : "",
      semesterId: course.semesterId ? String(course.semesterId) : "",
      facultyId: course.facultyId ? String(course.facultyId) : "",
      description: course.description ?? "",
    });
    setDialogOpen(true);
  }

  function handleSave() {
    if (!form.name.trim() || !form.code.trim() || !form.credits) {
      toast({ title: "Name, code and credits are required", variant: "destructive" }); return;
    }
    const data = {
      name: form.name.trim(),
      code: form.code.trim().toUpperCase(),
      credits: parseInt(form.credits),
      departmentId: form.departmentId ? parseInt(form.departmentId) : null,
      semesterId: form.semesterId ? parseInt(form.semesterId) : null,
      facultyId: form.facultyId ? parseInt(form.facultyId) : null,
      description: form.description.trim() || undefined,
    };
    if (editing) {
      updateMutation.mutate({ id: editing.id, data }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListCoursesQueryKey({ search }) });
          toast({ title: "Course updated" });
          setDialogOpen(false);
        },
        onError: () => toast({ title: "Error updating course", variant: "destructive" }),
      });
    } else {
      createMutation.mutate({ data }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListCoursesQueryKey({ search }) });
          toast({ title: "Course created" });
          setDialogOpen(false);
        },
        onError: () => toast({ title: "Error creating course", variant: "destructive" }),
      });
    }
  }

  function handleDelete(id: number) {
    if (!confirm("Delete this course?")) return;
    deleteMutation.mutate({ id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListCoursesQueryKey({ search }) });
        toast({ title: "Course deleted" });
      },
      onError: () => toast({ title: "Error deleting course", variant: "destructive" }),
    });
  }

  const isSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-3xl font-bold tracking-tight">Courses</h1>
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" />
          Add Course
        </Button>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-4">
          <CardTitle>Course Catalog</CardTitle>
          <div className="relative w-64">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search courses..."
              className="pl-8"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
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
                    <TableHead>Code</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Department</TableHead>
                    <TableHead>Faculty</TableHead>
                    <TableHead>Credits</TableHead>
                    <TableHead>Students</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {courses?.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">No courses found.</TableCell>
                    </TableRow>
                  ) : courses?.map(course => (
                    <TableRow key={course.id}>
                      <TableCell className="font-medium font-mono">{course.code}</TableCell>
                      <TableCell>{course.name}</TableCell>
                      <TableCell>{course.departmentName || "—"}</TableCell>
                      <TableCell>{course.facultyName || "—"}</TableCell>
                      <TableCell>{course.credits}</TableCell>
                      <TableCell>{course.studentCount}</TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(course)}>
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => handleDelete(course.id)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Course" : "Add Course"}</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-2">
            <div className="col-span-2 space-y-1.5">
              <Label>Course Name <span className="text-destructive">*</span></Label>
              <Input placeholder="e.g. Data Structures and Algorithms" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label>Code <span className="text-destructive">*</span></Label>
              <Input placeholder="e.g. CS301" value={form.code} onChange={e => setForm(f => ({ ...f, code: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label>Credits <span className="text-destructive">*</span></Label>
              <Input type="number" min={1} max={6} value={form.credits} onChange={e => setForm(f => ({ ...f, credits: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label>Department</Label>
              <Select value={form.departmentId || "none"} onValueChange={v => setForm(f => ({ ...f, departmentId: v === "none" ? "" : v }))}>
                <SelectTrigger><SelectValue placeholder="Select dept." /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">— None —</SelectItem>
                  {departments?.map(d => <SelectItem key={d.id} value={String(d.id)}>{d.code} — {d.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Semester</Label>
              <Select value={form.semesterId || "none"} onValueChange={v => setForm(f => ({ ...f, semesterId: v === "none" ? "" : v }))}>
                <SelectTrigger><SelectValue placeholder="Select semester" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">— None —</SelectItem>
                  {semesters?.map(s => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="col-span-2 space-y-1.5">
              <Label>Assigned Faculty</Label>
              <Select value={form.facultyId || "none"} onValueChange={v => setForm(f => ({ ...f, facultyId: v === "none" ? "" : v }))}>
                <SelectTrigger><SelectValue placeholder="Select faculty" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">— None —</SelectItem>
                  {facultyList.map((u: any) => <SelectItem key={u.id} value={String(u.id)}>{u.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="col-span-2 space-y-1.5">
              <Label>Description</Label>
              <Input placeholder="Brief course description (optional)" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={isSaving}>
              {isSaving ? "Saving…" : editing ? "Update" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
