import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { Sparkles, LogOut, Settings } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { NotificationBell } from "@/components/NotificationBell";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const LINKS = [
  { path: "/learner", label: "Home" },
  { path: "/learner/courses", label: "My Learning" },
  { path: "/learner/achievements", label: "Achievements" },
  { path: "/learner/certificates", label: "Certificates" },
];

/** Top-bar layout for learners (Coursera-style). Other roles keep the sidebar. */
export function LearnerShell({ children }: { children: React.ReactNode }) {
  const { user, signOut } = useAuth();
  const { pathname } = useLocation();

  useEffect(() => {
    document.body.classList.add("learner-theme");
    return () => document.body.classList.remove("learner-theme");
  }, []);

  const name = user?.user_metadata?.full_name || user?.email || "";

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 bg-card border-b">
        <div className="mx-auto max-w-7xl px-4 h-16 flex items-center gap-6">
          <Link to="/learner" className="flex items-center gap-2 shrink-0">
            <Sparkles className="h-6 w-6 text-primary" />
            <span className="font-bold text-xl text-primary tracking-tight">Pathshala</span>
          </Link>
          <nav className="hidden md:flex items-center gap-1 flex-1">
            {LINKS.map((l) => (
              <Link
                key={l.path}
                to={l.path}
                className={cn(
                  "px-3 h-16 inline-flex items-center text-sm font-medium border-b-2 transition-colors",
                  pathname === l.path ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2 ml-auto">
            <NotificationBell />
            <DropdownMenu>
              <DropdownMenuTrigger className="rounded-full outline-none focus-visible:ring-2 ring-primary">
                <Avatar className="h-9 w-9">
                  <AvatarFallback className="bg-primary text-primary-foreground text-sm">
                    {name.charAt(0).toUpperCase() || "U"}
                  </AvatarFallback>
                </Avatar>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="truncate">{name}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {/* mobile nav */}
                <div className="md:hidden">
                  {LINKS.map((l) => (
                    <DropdownMenuItem key={l.path} asChild><Link to={l.path}>{l.label}</Link></DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                </div>
                <DropdownMenuItem asChild><Link to="/settings"><Settings className="h-4 w-4 mr-2" />Settings</Link></DropdownMenuItem>
                <DropdownMenuItem onClick={signOut} className="text-destructive"><LogOut className="h-4 w-4 mr-2" />Sign out</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>
      <main>{children}</main>
    </div>
  );
}
