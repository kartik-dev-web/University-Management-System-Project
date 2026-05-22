import { useListNotices, useDeleteNotice, getListNoticesQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Plus, Trash2, Edit, Pin } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardFooter, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";

export default function AdminNotices() {
  const { data, isLoading } = useListNotices();
  const deleteMutation = useDeleteNotice();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const handleDelete = (id: number) => {
    if (confirm("Are you sure you want to delete this notice?")) {
      deleteMutation.mutate(
        { id },
        {
          onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: getListNoticesQueryKey() });
            toast({ title: "Notice deleted successfully" });
          },
          onError: () => {
            toast({ title: "Error deleting notice", variant: "destructive" });
          }
        }
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-3xl font-bold tracking-tight">Notices</h1>
        <Button>
          <Plus className="mr-2 h-4 w-4" />
          Create Notice
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {isLoading ? (
          [1, 2, 3, 4].map(i => <Skeleton key={i} className="h-48 rounded-xl" />)
        ) : (
          data?.map((notice) => (
            <Card key={notice.id} className={`flex flex-col ${notice.isPinned ? 'border-primary shadow-sm' : ''}`}>
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      {notice.isPinned && <Pin className="h-4 w-4 text-primary" />}
                      <CardTitle className="text-lg">{notice.title}</CardTitle>
                    </div>
                    <CardDescription>
                      Posted by {notice.authorName} on {new Date(notice.createdAt).toLocaleDateString()}
                    </CardDescription>
                  </div>
                  <Badge variant="outline" className="capitalize">{notice.target}</Badge>
                </div>
              </CardHeader>
              <CardContent className="flex-1">
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">{notice.content}</p>
              </CardContent>
              <CardFooter className="pt-4 border-t flex justify-end space-x-2">
                <Button variant="ghost" size="sm">
                  <Edit className="h-4 w-4 mr-2" />
                  Edit
                </Button>
                <Button variant="ghost" size="sm" className="text-destructive" onClick={() => handleDelete(notice.id)}>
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
