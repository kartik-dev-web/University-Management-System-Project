import { useListNotices } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Pin } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export default function StudentNotices() {
  const { data, isLoading } = useListNotices();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-3xl font-bold tracking-tight">Notice Board</h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {isLoading ? (
          [1, 2, 3, 4].map(i => <Skeleton key={i} className="h-48 rounded-xl" />)
        ) : (
          data?.filter(n => n.target === 'all' || n.target === 'students').map((notice) => (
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
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
