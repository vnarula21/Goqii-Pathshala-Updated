import { Link, useSearchParams } from "react-router-dom";
import { AccessRequestsPanel, usePendingRequestCount } from "@/components/AccessRequestsPanel";
import { AppSidebar } from "@/components/AppSidebar";
import { Button } from "@/components/ui/button";
import { LearnerProgressTable } from "@/components/LearnerProgressTable";
import { CourseProgressSummaryTable } from "@/components/CourseProgressSummaryTable";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ArrowLeft } from "lucide-react";

export default function LearnerProgressPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "learners";
  const pendingCount = usePendingRequestCount();
  return (
    <AppSidebar>
      <div className="min-h-screen bg-background">
        <div className="container mx-auto px-4 py-8 max-w-7xl">
          {/* Header */}
          <div className="flex items-center gap-4 mb-6">
            <Button variant="ghost" size="icon" asChild>
              <Link to="/manager">
                <ArrowLeft className="w-5 h-5" />
              </Link>
            </Button>
            <div className="flex-1">
              <h1 className="text-2xl font-bold">Progress</h1>
              <p className="text-muted-foreground">
                Track course and assessment progress for all learners
              </p>
            </div>
          </div>

          <Tabs value={tab} onValueChange={(v) => setParams(v === "learners" ? {} : { tab: v }, { replace: true })}>
            <TabsList className="mb-4">
              <TabsTrigger value="learners">Learner Progress</TabsTrigger>
              <TabsTrigger value="courses">Course Progress</TabsTrigger>
              <TabsTrigger value="requests" className="gap-2">
                Access Requests
                {pendingCount > 0 && <span className="h-5 min-w-5 px-1 rounded-full bg-destructive text-destructive-foreground text-xs flex items-center justify-center">{pendingCount}</span>}
              </TabsTrigger>
            </TabsList>
            <TabsContent value="learners">
              <LearnerProgressTable />
            </TabsContent>
            <TabsContent value="courses">
              <CourseProgressSummaryTable />
            </TabsContent>
            <TabsContent value="requests">
              <AccessRequestsPanel />
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </AppSidebar>
  );
}
