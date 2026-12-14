import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Sparkles, Presentation, FileText, BookOpen, Video, ChevronDown, HelpCircle, ClipboardList, Check, ImagePlus, X } from "lucide-react";
import { UseModuleForge, ForgeInputs, FormatType } from "@/hooks/useModuleForge";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { THEME_PRESETS, autoTheme, deriveTheme } from "@/lib/slideSpec";

interface Step1Props {
  forge: UseModuleForge;
}

const formatOptions = [
  { type: "PPT" as FormatType, icon: Presentation, label: "Presentation", color: "bg-blue-500" },
  { type: "Article" as FormatType, icon: FileText, label: "Article", color: "bg-green-500" },
  { type: "Document" as FormatType, icon: BookOpen, label: "Document", color: "bg-yellow-500" },
  // Video script format is on hold for now (kept in code, hidden from the picker).
];

export default function Step1ModuleInputs({ forge }: Step1Props) {
  const existingInputs = forge.module.forgeInputs;
  const { user } = useAuth();

  // Brand colour: "auto" (picked from the topic), a preset id, or "custom"
  const [brandChoice, setBrandChoice] = useState<string>(existingInputs?.brandChoice || "auto");
  const [brandCustom, setBrandCustom] = useState<string>(existingInputs?.brandCustom || "#1d4ed8");

  // Optional company logo (placed on generated slides / article / document headers)
  const [addLogo, setAddLogo] = useState(!!existingInputs?.logoUrl);
  const [logoUrl, setLogoUrl] = useState<string>(existingInputs?.logoUrl || "");
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    if (!["image/png", "image/jpeg", "image/webp", "image/svg+xml"].includes(file.type)) {
      toast.error("Please upload a PNG, JPG, WebP or SVG logo");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Logo must be smaller than 2 MB");
      return;
    }
    setIsUploadingLogo(true);
    try {
      const ext = file.name.split(".").pop() || "png";
      // First folder must be the user id (storage policy)
      const path = `${user.id}/forge-logos/${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from("module-files").upload(path, file, { contentType: file.type });
      if (error) throw error;
      const { data } = supabase.storage.from("module-files").getPublicUrl(path);
      setLogoUrl(data.publicUrl);
      toast.success("Logo uploaded");
    } catch (err) {
      console.error(err);
      toast.error("Logo upload failed");
    } finally {
      setIsUploadingLogo(false);
      if (logoInputRef.current) logoInputRef.current.value = "";
    }
  };
  
  // Topic details
  const [topic, setTopic] = useState(existingInputs?.topic || "");
  const [description, setDescription] = useState(existingInputs?.description || "");
  const [scope, setScope] = useState(existingInputs?.scope || "");
  const [depth, setDepth] = useState<"Quick" | "Standard" | "Deep">(existingInputs?.depth || "Standard");
  const [imagesRequired, setImagesRequired] = useState(existingInputs?.imagesRequired ?? true);

  // Format selection
  const [selectedFormat, setSelectedFormat] = useState<FormatType>(existingInputs?.format || "PPT");
  
  // PPT preferences
  const [numberOfSlides, setNumberOfSlides] = useState(existingInputs?.formatPreferences?.numberOfSlides || 10);
  const [includeSpeakerNotes, setIncludeSpeakerNotes] = useState(existingInputs?.formatPreferences?.includeSpeakerNotes ?? true);

  // Article preferences
  const [readingLength, setReadingLength] = useState<"Short" | "Medium" | "Long">(
    (existingInputs?.formatPreferences?.readingLength as any) || "Medium"
  );
  const [includeHeadings, setIncludeHeadings] = useState(existingInputs?.formatPreferences?.includeHeadings ?? true);

  // Document preferences
  const [formatStyle, setFormatStyle] = useState<"Textbook" | "Workbook">(
    (existingInputs?.formatPreferences?.formatStyle as any) || "Textbook"
  );
  const [includeSummaryBoxes, setIncludeSummaryBoxes] = useState(existingInputs?.formatPreferences?.includeSummaryBoxes ?? true);

  // Video preferences
  const [durationSeconds, setDurationSeconds] = useState<number>(
    (existingInputs?.formatPreferences?.durationSeconds as any) || 60
  );
  const [outputType, setOutputType] = useState<"Script only" | "Script + Storyboard">(
    (existingInputs?.formatPreferences?.outputType as any) || "Script only"
  );

  // Quiz config
  const [includeQuiz, setIncludeQuiz] = useState(existingInputs?.includeQuiz ?? false);
  const [quizQuestions, setQuizQuestions] = useState(existingInputs?.quizSettings?.numberOfQuestions || 5);
  const [quizDifficulty, setQuizDifficulty] = useState<"Easy" | "Medium" | "Hard">(existingInputs?.quizSettings?.difficulty || "Medium");
  const [quizTypes, setQuizTypes] = useState<("MCQ" | "True-False" | "Scenario")[]>(existingInputs?.quizSettings?.types || ["MCQ"]);

  // Assignment config
  const [includeAssignments, setIncludeAssignments] = useState(existingInputs?.includeAssignments ?? false);
  const [assignmentCount, setAssignmentCount] = useState(existingInputs?.assignmentSettings?.numberOfAssignments || 2);
  const [assignmentType, setAssignmentType] = useState<"worksheet" | "case study" | "project">(existingInputs?.assignmentSettings?.type || "worksheet");
  const [rubricRequired, setRubricRequired] = useState(existingInputs?.assignmentSettings?.rubricRequired ?? false);

  // Collapsible state
  const [formatOpen, setFormatOpen] = useState(true);
  const [quizOpen, setQuizOpen] = useState(false);
  const [assignmentOpen, setAssignmentOpen] = useState(false);

  const [isGenerating, setIsGenerating] = useState(false);

  const getFormatPreferences = () => {
    switch (selectedFormat) {
      case "PPT":
        return { numberOfSlides, includeSpeakerNotes, includeImages: imagesRequired };
      case "Article":
        return { readingLength, includeHeadings, includeImages: imagesRequired };
      case "Document":
        return { formatStyle, includeSummaryBoxes, includeImages: imagesRequired };
      case "Video":
        return { durationSeconds, outputType, voiceTone: "Professional" };
      default:
        return {};
    }
  };

  const handleGeneratePrompt = async () => {
    if (!topic || !description || !scope) {
      toast.error("Please fill in all required fields");
      return;
    }
    if (addLogo && !logoUrl) {
      toast.error("Upload your logo, or switch off 'Add company logo'");
      return;
    }

    const inputs: ForgeInputs = {
      topic,
      description,
      scope,
      depth,
      imagesRequired,
      style: "Professional",
      format: selectedFormat,
      formatPreferences: getFormatPreferences(),
      includeQuiz,
      quizSettings: includeQuiz ? {
        numberOfQuestions: quizQuestions,
        difficulty: quizDifficulty,
        types: quizTypes,
      } : undefined,
      includeAssignments,
      assignmentSettings: includeAssignments ? {
        numberOfAssignments: assignmentCount,
        type: assignmentType,
        rubricRequired,
      } : undefined,
      logoUrl: addLogo && logoUrl ? logoUrl : undefined,
      brandChoice,
      brandCustom: brandChoice === "custom" ? brandCustom : undefined,
      brandTheme:
        brandChoice === "custom"
          ? deriveTheme(brandCustom)
          : THEME_PRESETS.find((p) => p.id === brandChoice)?.theme || autoTheme(topic),
    };

    setIsGenerating(true);
    try {
      await forge.saveInputs(inputs);
      const prompt = await forge.generatePrompt(inputs);
      await forge.approvePrompt(prompt);
      forge.setCurrentStep(2);
    } catch (err) {
      console.error(err);
    } finally {
      setIsGenerating(false);
    }
  };

  const renderFormatPreferences = () => {
    switch (selectedFormat) {
      case "PPT":
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <div>
                <Label>Number of Slides</Label>
                <Input type="number" value={numberOfSlides} onChange={(e) => setNumberOfSlides(parseInt(e.target.value) || 2)} min={2} max={30} />
              </div>
              <div className="flex items-center gap-2 pt-6">
                <Switch checked={includeSpeakerNotes} onCheckedChange={setIncludeSpeakerNotes} />
                <div>
                  <Label>Speaker Notes</Label>
                  <p className="text-xs text-muted-foreground">Written into the prompt for every slide</p>
                </div>
              </div>
              <div className="flex items-center gap-2 pt-6">
                <Switch checked={imagesRequired} onCheckedChange={setImagesRequired} />
                <Label>Generate Images</Label>
              </div>
            </div>
          </div>
        );
      case "Article":
        return (
          <div className="grid grid-cols-3 gap-4">
            <div>
              <Label>Reading Length</Label>
              <Select value={readingLength} onValueChange={(v) => setReadingLength(v as typeof readingLength)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Short">Short</SelectItem>
                  <SelectItem value="Medium">Medium</SelectItem>
                  <SelectItem value="Long">Long</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2 pt-6">
              <Switch checked={includeHeadings} onCheckedChange={setIncludeHeadings} />
              <Label>Include Headings</Label>
            </div>
            <div className="flex items-center gap-2 pt-6">
              <Switch checked={imagesRequired} onCheckedChange={setImagesRequired} />
              <Label>Generate Images</Label>
            </div>
          </div>
        );
      case "Document":
        return (
          <div className="grid grid-cols-3 gap-4">
            <div>
              <Label>Format Style</Label>
              <Select value={formatStyle} onValueChange={(v) => setFormatStyle(v as typeof formatStyle)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Textbook">Textbook</SelectItem>
                  <SelectItem value="Workbook">Workbook</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2 pt-6">
              <Switch checked={includeSummaryBoxes} onCheckedChange={setIncludeSummaryBoxes} />
              <Label>Summary Boxes</Label>
            </div>
            <div className="flex items-center gap-2 pt-6">
              <Switch checked={imagesRequired} onCheckedChange={setImagesRequired} />
              <Label>Generate Images</Label>
            </div>
          </div>
        );
      case "Video":
        return (
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Duration</Label>
              <Select value={String(durationSeconds)} onValueChange={(v) => setDurationSeconds(parseInt(v))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="30">30 seconds</SelectItem>
                  <SelectItem value="60">1 minute</SelectItem>
                  <SelectItem value="90">1 min 30 secs</SelectItem>
                  <SelectItem value="120">2 minutes</SelectItem>
                  <SelectItem value="180">3 minutes</SelectItem>
                  <SelectItem value="300">5 minutes</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Output Type</Label>
              <Select value={outputType} onValueChange={(v) => setOutputType(v as typeof outputType)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Script only">Script only</SelectItem>
                  <SelectItem value="Script + Storyboard">Script + Storyboard</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        );
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold mb-1">Module Setup</h2>
        <p className="text-sm text-muted-foreground">
          Define your module topic, format, and preferences
        </p>
      </div>

      {/* Section 1: Topic Details */}
      <div className="space-y-4">
        <div>
          <Label htmlFor="topic">Topic *</Label>
          <Input
            id="topic"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="e.g., Introduction to Machine Learning"
          />
        </div>

        <div>
          <Label htmlFor="description">Topic Description *</Label>
          <Textarea
            id="description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brief 1-2 line description of what this module should cover..."
            rows={2}
            maxLength={200}
          />
          <p className="text-xs text-muted-foreground mt-1">{description.length}/200 characters</p>
        </div>

        <div>
          <Label htmlFor="scope">Scope / Sub-topics *</Label>
          <Textarea
            id="scope"
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            placeholder="List the sub-topics to cover (one per line or bullet points)..."
            rows={4}
          />
          <p className="text-xs text-muted-foreground mt-1">
            Use line breaks or bullets to separate sub-topics
          </p>
        </div>

        <div>
          <Label htmlFor="depth">Depth</Label>
          <Select value={depth} onValueChange={(v) => setDepth(v as typeof depth)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Quick">Quick - Brief explanations</SelectItem>
              <SelectItem value="Standard">Standard - Moderate detail</SelectItem>
              <SelectItem value="Deep">Deep - Detailed with examples</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Brand colour */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div>
            <Label className="font-medium">Colour theme</Label>
            <p className="text-xs text-muted-foreground">Used for slide accents. "Auto" picks a good-looking colour for your topic.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setBrandChoice("auto")}
              className={`px-3 py-1.5 rounded-full border text-sm ${brandChoice === "auto" ? "border-primary bg-primary/10 font-medium" : "hover:bg-muted"}`}
            >
              Auto
            </button>
            {THEME_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                title={p.label}
                onClick={() => setBrandChoice(p.id)}
                className={`h-8 w-8 rounded-full border-2 ${brandChoice === p.id ? "border-foreground ring-2 ring-offset-2 ring-primary/40" : "border-transparent"}`}
                style={{ background: p.theme.accent }}
              />
            ))}
            <label
              title="Custom colour"
              className={`flex items-center gap-1.5 px-2 py-1 rounded-full border text-sm cursor-pointer ${brandChoice === "custom" ? "border-primary bg-primary/10" : "hover:bg-muted"}`}
            >
              <input
                type="color"
                value={brandCustom}
                onChange={(e) => { setBrandCustom(e.target.value); setBrandChoice("custom"); }}
                className="h-6 w-6 p-0 border-0 bg-transparent cursor-pointer"
              />
              Custom
            </label>
          </div>
        </CardContent>
      </Card>

      {/* Company logo (optional) */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex items-center gap-3">
            <Switch checked={addLogo} onCheckedChange={(v) => { setAddLogo(v); if (!v) setLogoUrl(""); }} />
            <div>
              <Label className="font-medium">Add company logo</Label>
              <p className="text-xs text-muted-foreground">Shown on the slides, article and document you generate</p>
            </div>
          </div>
          {addLogo && (
            <div className="flex items-center gap-4">
              {logoUrl ? (
                <div className="relative border rounded-md bg-white p-2">
                  <img src={logoUrl} alt="Company logo" className="h-14 max-w-[160px] object-contain" />
                  <button
                    type="button"
                    onClick={() => setLogoUrl("")}
                    className="absolute -top-2 -right-2 rounded-full bg-destructive text-destructive-foreground p-0.5"
                    aria-label="Remove logo"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : null}
              <input ref={logoInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden" onChange={handleLogoUpload} />
              <Button type="button" variant="outline" size="sm" disabled={isUploadingLogo} onClick={() => logoInputRef.current?.click()}>
                {isUploadingLogo ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <ImagePlus className="h-4 w-4 mr-2" />}
                {logoUrl ? "Replace logo" : "Upload logo"}
              </Button>
              <span className="text-xs text-muted-foreground">PNG, JPG, WebP or SVG, up to 2 MB</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Section 2: Output Format */}
      <Collapsible open={formatOpen} onOpenChange={setFormatOpen}>
        <CollapsibleTrigger asChild>
          <Button variant="outline" className="w-full justify-between">
            <span className="flex items-center gap-2">
              <Presentation className="h-4 w-4" />
              Output Format: {selectedFormat}
            </span>
            <ChevronDown className={`h-4 w-4 transition-transform ${formatOpen ? "rotate-180" : ""}`} />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent className="mt-3 space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {formatOptions.map((option) => (
              <Card
                key={option.type}
                className={`cursor-pointer transition-all hover:shadow-md ${
                  selectedFormat === option.type ? "ring-2 ring-primary" : ""
                }`}
                onClick={() => setSelectedFormat(option.type)}
              >
                <CardContent className="p-3 text-center">
                  <div className={`h-10 w-10 rounded-lg ${option.color} flex items-center justify-center mx-auto mb-1.5`}>
                    <option.icon className="h-5 w-5 text-white" />
                  </div>
                  <p className="font-medium text-sm">{option.label}</p>
                  {selectedFormat === option.type && (
                    <Check className="h-4 w-4 text-primary mx-auto mt-0.5" />
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
          {renderFormatPreferences()}
        </CollapsibleContent>
      </Collapsible>

      {/* Section 3: Quiz Configuration */}
      <Collapsible open={quizOpen} onOpenChange={setQuizOpen}>
        <CollapsibleTrigger asChild>
          <Button variant="outline" className="w-full justify-between">
            <span className="flex items-center gap-2">
              <HelpCircle className="h-4 w-4" />
              Quiz {includeQuiz ? `(${quizQuestions} questions, ${quizDifficulty})` : "(Disabled)"}
            </span>
            <ChevronDown className={`h-4 w-4 transition-transform ${quizOpen ? "rotate-180" : ""}`} />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent className="mt-3">
          <Card>
            <CardContent className="p-4 space-y-4">
              <div className="flex items-center gap-3">
                <Switch checked={includeQuiz} onCheckedChange={setIncludeQuiz} />
                <Label className="font-medium">Include Quiz</Label>
              </div>
              {includeQuiz && (
                <div className="space-y-4">
                  <div className="grid grid-cols-3 gap-4">
                    <div>
                      <Label>Number of Questions</Label>
                      <Input type="number" value={quizQuestions} onChange={(e) => setQuizQuestions(parseInt(e.target.value) || 5)} min={3} max={20} />
                    </div>
                    <div>
                      <Label>Difficulty</Label>
                      <Select value={quizDifficulty} onValueChange={(v) => setQuizDifficulty(v as typeof quizDifficulty)}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Easy">Easy</SelectItem>
                          <SelectItem value="Medium">Medium</SelectItem>
                          <SelectItem value="Hard">Hard</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Question Types</Label>
                      <div className="flex flex-wrap gap-3 mt-2">
                        {([["MCQ", "Multiple Choice"], ["True-False", "True/False"], ["Scenario", "Scenario"]] as const).map(([value, label]) => (
                          <label key={value} className="flex items-center gap-2 cursor-pointer">
                            <Checkbox
                              checked={quizTypes.includes(value)}
                              onCheckedChange={(checked) => {
                                if (checked) {
                                  setQuizTypes([...quizTypes, value]);
                                } else if (quizTypes.length > 1) {
                                  setQuizTypes(quizTypes.filter(t => t !== value));
                                }
                              }}
                            />
                            <span className="text-sm">{label}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </CollapsibleContent>
      </Collapsible>

      {/* Section 4: Assignment Configuration */}
      <Collapsible open={assignmentOpen} onOpenChange={setAssignmentOpen}>
        <CollapsibleTrigger asChild>
          <Button variant="outline" className="w-full justify-between">
            <span className="flex items-center gap-2">
              <ClipboardList className="h-4 w-4" />
              Assignments {includeAssignments ? `(${assignmentCount} ${assignmentType})` : "(Disabled)"}
            </span>
            <ChevronDown className={`h-4 w-4 transition-transform ${assignmentOpen ? "rotate-180" : ""}`} />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent className="mt-3">
          <Card>
            <CardContent className="p-4 space-y-4">
              <div className="flex items-center gap-3">
                <Switch checked={includeAssignments} onCheckedChange={setIncludeAssignments} />
                <Label className="font-medium">Include Assignments</Label>
              </div>
              {includeAssignments && (
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <Label>Number of Assignments</Label>
                    <Input type="number" value={assignmentCount} onChange={(e) => setAssignmentCount(parseInt(e.target.value) || 2)} min={1} max={5} />
                  </div>
                  <div>
                    <Label>Type</Label>
                    <Select value={assignmentType} onValueChange={(v) => setAssignmentType(v as typeof assignmentType)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="worksheet">Worksheet</SelectItem>
                        <SelectItem value="case study">Case Study</SelectItem>
                        <SelectItem value="project">Project</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex items-center gap-2 pt-6">
                    <Switch checked={rubricRequired} onCheckedChange={setRubricRequired} />
                    <Label>Include Rubric</Label>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </CollapsibleContent>
      </Collapsible>

      {/* Generate Button */}
      <div className="flex justify-end">
        <Button onClick={handleGeneratePrompt} disabled={isGenerating} size="lg">
          {isGenerating ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Generating Prompt...
            </>
          ) : (
            <>
              <Sparkles className="mr-2 h-4 w-4" />
              Generate Prompt
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
