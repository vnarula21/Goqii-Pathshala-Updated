import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { RefreshCw } from "lucide-react";
import { AppSidebar } from "@/components/AppSidebar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Sparkles, Upload, ArrowLeft } from "lucide-react";
import ModuleForgeWizard from "@/components/forge/ModuleForgeWizard";
import ModuleUploader from "@/components/ModuleUploader";

type CreationMode = "select" | "ai" | "upload";

export default function ModuleCreationHub() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<CreationMode>("select");
  const [params] = useSearchParams();
  const replacesId = params.get("replaces");
  const [replacing, setReplacing] = useState<{ title: string; isForge: boolean } | null>(null);

  // Replacing an existing module: jump straight to the right flow for that module.
  useEffect(() => {
    if (!replacesId) return;
    supabase.from("modules").select("title, forge_status, formatted_output").eq("id", replacesId).single().then(({ data }) => {
      if (!data) return;
      const isForge = !!(data.forge_status && data.formatted_output);
      setReplacing({ title: data.title, isForge });
      setMode(isForge ? "ai" : "upload");
    });
  }, [replacesId]);

  const handleBack = () => {
    if (mode === "select") {
      navigate("/library");
    } else {
      setMode("select");
    }
  };

  const creationOptions = [
    {
      id: "ai" as const,
      icon: Sparkles,
      title: "Create with AI",
      description: "Generate learning modules using AI with a step-by-step workflow. Create prompts, generate content, and format into PPT, Article, Document, or Video.",
      gradient: "from-primary/20 to-primary/5",
      iconBg: "bg-primary/10",
      iconColor: "text-primary"
    },
    {
      id: "upload" as const,
      icon: Upload,
      title: "Upload Your Own",
      description: "Upload existing content like videos, PowerPoints, PDFs, or documents. Optionally attach an assessment quiz to your content.",
      gradient: "from-secondary/20 to-secondary/5",
      iconBg: "bg-secondary",
      iconColor: "text-secondary-foreground"
    }
  ];

  return (
    <AppSidebar>
      <div className="min-h-screen bg-background">
        <main className="container mx-auto px-4 py-8">
          <Button variant="ghost" onClick={handleBack} className="mb-6">
            <ArrowLeft className="mr-2 h-4 w-4" />
            {mode === "select" ? "Back to Library" : "Back to Options"}
          </Button>

          {mode === "select" && (
            <>
              <div className="text-center mb-12">
                <h1 className="text-4xl font-bold text-foreground mb-4">Create New Module</h1>
                <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
                  Choose how you want to create your learning content
                </p>
              </div>

              <div className="grid md:grid-cols-2 gap-6 max-w-3xl mx-auto">
                {creationOptions.map((option) => (
                  <Card 
                    key={option.id}
                    className={`cursor-pointer transition-all duration-300 hover:scale-105 hover:shadow-xl border-2 hover:border-primary/50 bg-gradient-to-br ${option.gradient}`}
                    onClick={() => setMode(option.id)}
                  >
                    <CardHeader className="text-center pb-4">
                      <div className={`h-16 w-16 rounded-2xl ${option.iconBg} flex items-center justify-center mx-auto mb-4`}>
                        <option.icon className={`h-8 w-8 ${option.iconColor}`} />
                      </div>
                      <CardTitle className="text-xl">{option.title}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <CardDescription className="text-center text-sm">
                        {option.description}
                      </CardDescription>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </>
          )}

          {replacing && (
            <div className="mb-6 flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
              <RefreshCw className="h-4 w-4 mt-0.5 shrink-0" />
              <div>
                <p className="font-medium">You are creating a new version of "{replacing.title}"</p>
                <p>
                  {replacing.isForge ? "Your existing content is loaded so you can edit it. " : "Upload the new file below. "}
                  Learners keep seeing the current version until an SME expert approves this one. After approval it replaces the old version everywhere; learners who completed it keep their completion, and anyone who was part-way is asked to restart.
                </p>
              </div>
            </div>
          )}
          {mode === "ai" && <ModuleForgeWizard preloadModuleId={replacing?.isForge ? replacesId || undefined : undefined} />}
          {mode === "upload" && <ModuleUploader />}
        </main>
      </div>
    </AppSidebar>
  );
}
