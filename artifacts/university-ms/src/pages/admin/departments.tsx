import { useListDepartments, useDeleteDepartment, getListDepartmentsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Plus, Trash2, Edit, Building2, Users, BookOpen } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";

export default function AdminDepartments() {
  const { data: departments, isLoading } = useListDepartments();
  const deleteMutation = useDeleteDepartment();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const handleDelete = (id: number) => {
    if (confirm("Are you sure you want to delete this department?")) {
      deleteMutation.mutate(
        { id },
        {
          onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: getListDepartmentsQueryKey() });
            toast({ title: "Department deleted successfully" });
          },
          onError: () => {
            toast({ title: "Error deleting department", variant: "destructive" });
          }
        }
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-3xl font-bold tracking-tight">Departments</h1>
        <Button>
          <Plus className="mr-2 h-4 w-4" />
          Add Department
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {isLoading ? (
          [1, 2, 3, 4, 5, 6].map(i => <Skeleton key={i} className="h-48 rounded-xl" />)
        ) : (
          departments?.map((dept) => (
            <Card key={dept.id} className="flex flex-col">
              <CardHeader className="pb-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <Building2 className="h-5 w-5 text-primary" />
                    <CardTitle className="text-lg">{dept.name}</CardTitle>
                  </div>
                  <span className="text-sm font-medium px-2 py-1 bg-muted rounded-md">{dept.code}</span>
                </div>
                {dept.headName && (
                  <p className="text-sm text-muted-foreground mt-2">Head: {dept.headName}</p>
                )}
              </CardHeader>
              <CardContent className="pb-4 flex-1">
                <div className="flex justify-between items-center text-sm">
                  <div className="flex items-center space-x-1 text-muted-foreground">
                    <Users className="h-4 w-4" />
                    <span>{dept.studentCount} Students</span>
                  </div>
                  <div className="flex items-center space-x-1 text-muted-foreground">
                    <Users className="h-4 w-4" />
                    <span>{dept.facultyCount} Faculty</span>
                  </div>
                </div>
                <div className="flex items-center space-x-1 text-sm text-muted-foreground mt-2">
                  <BookOpen className="h-4 w-4" />
                  <span>{dept.courseCount} Courses</span>
                </div>
              </CardContent>
              <CardFooter className="pt-4 border-t flex justify-end space-x-2">
                <Button variant="outline" size="sm">
                  <Edit className="h-4 w-4 mr-2" />
                  Edit
                </Button>
                <Button variant="outline" size="sm" className="text-destructive" onClick={() => handleDelete(dept.id)}>
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete
                </Button>
              </CardFooter>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
