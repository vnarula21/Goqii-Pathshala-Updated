import { useState } from "react";
import { AppSidebar } from "@/components/AppSidebar";
import { useAuth } from "@/hooks/useAuth";
import { useLearners } from "@/hooks/useLearners";
import { useTeam } from "@/hooks/useTeam";
import { useLevels } from "@/hooks/useLevels";
import { useUsers } from "@/hooks/useUsers";
import { useUserRole, AppRole } from "@/hooks/useUserRole";
import { useUsersByRole, UserWithRole } from "@/hooks/useUsersByRole";
import { useOrganizations } from "@/hooks/useOrganizations";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { UserPlus, Loader2, Search, Globe, Lock, Building2, MoreHorizontal, Pencil, UserX, UserCheck, Trash2, Upload } from "lucide-react";
import { getRoleDisplayName } from "@/lib/roleDisplayNames";
import { BulkAddLearnersDialog } from "@/components/BulkAddLearnersDialog";

export default function UserManagement() {
  const { isAdmin } = useUserRole();
  const { learners, isLoading, toggleActive } = useLearners();
  const { canCreateContent, team, toggleTeamActive } = useTeam();
  const managerCanAddTeam = !isAdmin && canCreateContent;
  const { levels } = useLevels();
  const { createUser, deleteUser, bulkDeleteUsers, bulkCreateUsers, updateUserProfile, toggleUserActive, updateUserOrganizations } = useUsers();
  const [learnerToDelete, setLearnerToDelete] = useState<{ id: string; name: string } | null>(null);
  const [bulkAddOpen, setBulkAddOpen] = useState(false);
  const { user: currentUser } = useAuth();

  // Row selection for bulk delete, kept separately for each list/tab.
  const [selection, setSelection] = useState<Record<string, string[]>>({});
  const [bulkDelete, setBulkDelete] = useState<{ scope: string; users: { id: string; name: string }[] } | null>(null);
  const selectedIn = (scope: string) => selection[scope] ?? [];
  const toggleOne = (scope: string, id: string) =>
    setSelection((prev) => {
      const cur = prev[scope] ?? [];
      return { ...prev, [scope]: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] };
    });
  const toggleAll = (scope: string, ids: string[]) =>
    setSelection((prev) => {
      const cur = prev[scope] ?? [];
      const all = ids.length > 0 && ids.every((id) => cur.includes(id));
      return { ...prev, [scope]: all ? cur.filter((id) => !ids.includes(id)) : Array.from(new Set([...cur, ...ids])) };
    });
  const clearSelection = (scope: string) => setSelection((prev) => ({ ...prev, [scope]: [] }));
  const allSelected = (scope: string, ids: string[]) =>
    ids.length > 0 && ids.every((id) => selectedIn(scope).includes(id));
  const someSelected = (scope: string, ids: string[]) =>
    ids.some((id) => selectedIn(scope).includes(id)) && !allSelected(scope, ids);

  const headCheckbox = (scope: string, ids: string[]) => (
    <TableHead className="w-10">
      <Checkbox
        aria-label="Select all"
        checked={allSelected(scope, ids) ? true : someSelected(scope, ids) ? "indeterminate" : false}
        onCheckedChange={() => toggleAll(scope, ids)}
      />
    </TableHead>
  );
  const rowCheckbox = (scope: string, id: string, disabled = false) => (
    <TableCell className="w-10">
      <Checkbox
        aria-label="Select row"
        disabled={disabled}
        checked={selectedIn(scope).includes(id)}
        onCheckedChange={() => toggleOne(scope, id)}
      />
    </TableCell>
  );
  const bulkBar = (scope: string, rows: { id: string; full_name: string | null; email: string }[]) => {
    const ids = selectedIn(scope).filter((id) => rows.some((r) => r.id === id));
    if (ids.length === 0) return null;
    return (
      <div className="flex items-center justify-between rounded-md border bg-muted/50 px-3 py-2 mb-3">
        <span className="text-sm font-medium">{ids.length} selected</span>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => clearSelection(scope)}>Clear</Button>
          <Button
            variant="destructive"
            size="sm"
            disabled={bulkDeleteUsers.isPending}
            onClick={() =>
              setBulkDelete({
                scope,
                users: rows.filter((r) => ids.includes(r.id)).map((r) => ({ id: r.id, name: r.full_name || r.email })),
              })
            }
          >
            <Trash2 className="h-4 w-4 mr-1" /> Delete selected
          </Button>
        </div>
      </div>
    );
  };
  const { users: managers, isLoading: managersLoading } = useUsersByRole("manager");
  const { users: smes, isLoading: smesLoading } = useUsersByRole("sme");
  const { users: smeExperts, isLoading: smeExpertsLoading } = useUsersByRole("sme_expert");
  const { users: admins, isLoading: adminsLoading } = useUsersByRole("admin");
  const { organizations, isLoading: orgsLoading } = useOrganizations();

  // Find the Internal organization as default
  const internalOrg = organizations.find(org => org.name === "Internal");

  const [searchQuery, setSearchQuery] = useState("");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserWithRole | null>(null);
  const [editFormData, setEditFormData] = useState({
    fullName: "",
    selectedOrganizations: [] as string[],
  });
  const [newUser, setNewUser] = useState({
    email: "",
    password: "",
    fullName: "",
    role: "manager" as AppRole,
    organizationId: "",
  });
  const [managerRole, setManagerRole] = useState<"learner" | "sme" | "sme_expert">("learner");

  const filteredLearners = learners.filter(
    (learner) =>
      learner.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      learner.full_name?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleCreateUser = async () => {
    if (!newUser.email || !newUser.password || !newUser.fullName) return;
    
    // For managers (non-admin), role is always 'learner' and org is auto-assigned
    const effectiveRole = isAdmin ? newUser.role : (managerCanAddTeam ? managerRole : "learner");
    
    // Organization is required only for admin-created users (managers auto-assign)
    const organizationId = isAdmin ? (newUser.organizationId || internalOrg?.id) : undefined;
    
    if (isAdmin && !organizationId) {
      return; // Admin must select an organization
    }

    await createUser.mutateAsync({
      email: newUser.email,
      password: newUser.password,
      fullName: newUser.fullName,
      role: effectiveRole,
      organizationId: organizationId,
    });

    setIsDialogOpen(false);
    setNewUser({
      email: "",
      password: "",
      fullName: "",
      role: "manager",
      organizationId: "",
    });
    setManagerRole("learner");
  };

  const handleToggleActive = (userId: string, currentStatus: boolean) => {
    toggleActive.mutate({ userId, isActive: !currentStatus });
  };

  const handleToggleUserActive = (userId: string, currentStatus: boolean) => {
    toggleUserActive.mutate({ userId, isActive: !currentStatus });
  };

  const handleEditUser = (user: UserWithRole) => {
    setEditingUser(user);
    setEditFormData({
      fullName: user.full_name || "",
      selectedOrganizations: user.organizations?.map(o => o.id) || [],
    });
    setEditDialogOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!editingUser) return;

    // Update profile
    if (editFormData.fullName !== editingUser.full_name) {
      await updateUserProfile.mutateAsync({
        userId: editingUser.id,
        fullName: editFormData.fullName,
      });
    }

    // Update organizations
    const currentOrgIds = editingUser.organizations?.map(o => o.id) || [];
    const newOrgIds = editFormData.selectedOrganizations;
    const orgsChanged = JSON.stringify(currentOrgIds.sort()) !== JSON.stringify(newOrgIds.sort());
    
    if (orgsChanged) {
      await updateUserOrganizations.mutateAsync({
        userId: editingUser.id,
        organizationIds: newOrgIds,
      });
    }

    setEditDialogOpen(false);
    setEditingUser(null);
  };

  const handleOrgToggle = (orgId: string) => {
    setEditFormData(prev => ({
      ...prev,
      selectedOrganizations: prev.selectedOrganizations.includes(orgId)
        ? prev.selectedOrganizations.filter(id => id !== orgId)
        : [...prev.selectedOrganizations, orgId],
    }));
  };

  if (isLoading) {
    return (
      <AppSidebar>
        <div className="min-h-screen bg-gradient-subtle">
          <div className="flex items-center justify-center h-[60vh]">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        </div>
      </AppSidebar>
    );
  }

  return (
    <AppSidebar>
      <div className="min-h-screen bg-gradient-subtle">
        <div className="container mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold mb-2">
              {isAdmin ? "User Management" : "Team Members"}
            </h1>
            <p className="text-muted-foreground">
              {isAdmin ? "Create and manage all users" : managerCanAddTeam ? "Manage your learners and the module designers and SME experts of your organization" : "Manage learners and assign levels"}
            </p>
          </div>
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button>
                <UserPlus className="mr-2 h-4 w-4" />
                {isAdmin ? "Create User" : managerCanAddTeam ? "Add team member" : "Add Learner"}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{isAdmin ? "Create New User" : managerCanAddTeam ? "Add team member" : "Add New Learner"}</DialogTitle>
                <DialogDescription>
                  {isAdmin 
                    ? "Fill in the details to create a new user account."
                    : "Add a new learner to your organization. They will be automatically assigned to your organization."}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor="fullName">Full Name</Label>
                  <Input
                    id="fullName"
                    value={newUser.fullName}
                    onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })}
                    placeholder="John Doe"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    value={newUser.email}
                    onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                    placeholder="john@example.com"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <Input
                    id="password"
                    type="password"
                    value={newUser.password}
                    onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                    placeholder="••••••••"
                  />
                  <p className="text-xs text-muted-foreground">
                    This temporary password is emailed to the user, who must change it on first sign-in.
                  </p>
                </div>
                {managerCanAddTeam && (
                  <div className="space-y-2">
                    <Label htmlFor="role">Role</Label>
                    <Select value={managerRole} onValueChange={(v) => setManagerRole(v as "learner" | "sme" | "sme_expert")}>
                      <SelectTrigger><SelectValue placeholder="Select role" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="learner">Learner</SelectItem>
                        <SelectItem value="sme">Module designer (creates modules)</SelectItem>
                        <SelectItem value="sme_expert">SME expert (approves modules, creates courses)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
                {isAdmin && (
                  <div className="space-y-2">
                    <Label htmlFor="role">Role</Label>
                    <Select
                      value={newUser.role}
                      onValueChange={(value) => setNewUser({ ...newUser, role: value as AppRole })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select role" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="manager">{getRoleDisplayName("manager")}</SelectItem>
                        <SelectItem value="sme">{getRoleDisplayName("sme")}</SelectItem>
                        <SelectItem value="sme_expert">{getRoleDisplayName("sme_expert")}</SelectItem>
                        <SelectItem value="admin">{getRoleDisplayName("admin")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
                {isAdmin && (
                  <div className="space-y-2">
                    <Label htmlFor="organization" className="flex items-center gap-1">
                      <Building2 className="h-4 w-4" />
                      Organization
                    </Label>
                    <Select
                      value={newUser.organizationId || internalOrg?.id || ""}
                      onValueChange={(value) => setNewUser({ ...newUser, organizationId: value })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select organization" />
                      </SelectTrigger>
                      <SelectContent>
                        {organizations.map((org) => (
                          <SelectItem key={org.id} value={org.id}>
                            <div className="flex items-center gap-2">
                              {org.name}
                              <Badge variant="outline" className="text-xs ml-1">
                                {org.access_type === "public" ? <Globe className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                              </Badge>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">
                      User's access to courses and modules is determined by organization
                    </p>
                  </div>
                )}
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={handleCreateUser} disabled={createUser.isPending}>
                  {createUser.isPending ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    "Create User"
                  )}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* Edit User Dialog */}
          <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Edit User</DialogTitle>
                <DialogDescription>
                  Update user details and organization assignments.
                </DialogDescription>
              </DialogHeader>
              {editingUser && (
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <Label htmlFor="editFullName">Full Name</Label>
                    <Input
                      id="editFullName"
                      value={editFormData.fullName}
                      onChange={(e) => setEditFormData({ ...editFormData, fullName: e.target.value })}
                      placeholder="John Doe"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Email</Label>
                    <Input value={editingUser.email} disabled className="bg-muted" />
                  </div>
                  <div className="space-y-2">
                    <Label className="flex items-center gap-1">
                      <Building2 className="h-4 w-4" />
                      Organizations
                    </Label>
                    <div className="border rounded-lg p-3 space-y-2 max-h-48 overflow-y-auto">
                      {organizations.map((org) => (
                        <div key={org.id} className="flex items-center gap-2">
                          <Checkbox
                            id={`org-${org.id}`}
                            checked={editFormData.selectedOrganizations.includes(org.id)}
                            onCheckedChange={() => handleOrgToggle(org.id)}
                          />
                          <label htmlFor={`org-${org.id}`} className="flex items-center gap-2 text-sm cursor-pointer">
                            {org.name}
                            <Badge variant="outline" className="text-xs">
                              {org.access_type === "public" ? <Globe className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                            </Badge>
                          </label>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
              <DialogFooter>
                <Button variant="outline" onClick={() => setEditDialogOpen(false)}>
                  Cancel
                </Button>
                <Button 
                  onClick={handleSaveEdit} 
                  disabled={updateUserProfile.isPending || updateUserOrganizations.isPending}
                >
                  {(updateUserProfile.isPending || updateUserOrganizations.isPending) ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    "Save Changes"
                  )}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        {isAdmin ? (
          <Tabs defaultValue="managers" className="space-y-6">
            <TabsList>
              <TabsTrigger value="managers">{getRoleDisplayName("manager")}s ({managers.length})</TabsTrigger>
              <TabsTrigger value="smes">{getRoleDisplayName("sme")}s ({smes.length})</TabsTrigger>
              <TabsTrigger value="sme_experts">{getRoleDisplayName("sme_expert")}s ({smeExperts.length})</TabsTrigger>
              <TabsTrigger value="admins">{getRoleDisplayName("admin")}s ({admins.length})</TabsTrigger>
            </TabsList>

            <TabsContent value="managers">
              <Card>
                <CardHeader>
                  <CardTitle>Managers</CardTitle>
                  <CardDescription>
                    Manager access to courses is determined by their organization's access type
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {managersLoading ? (
                    <div className="flex justify-center py-8">
                      <Loader2 className="h-6 w-6 animate-spin text-primary" />
                    </div>
                  ) : managers.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      No managers found. Create a manager using the "Create User" button above.
                    </div>
                  ) : (
                    <>
                    {bulkBar("managers", managers)}
                    <Table>
                      <TableHeader>
                        <TableRow>
                          {headCheckbox("managers", managers.filter((u) => u.id !== currentUser?.id).map((u) => u.id))}
                          <TableHead>Name</TableHead>
                          <TableHead>Email</TableHead>
                          <TableHead>Organization</TableHead>
                          <TableHead>Access</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Created</TableHead>
                          <TableHead className="w-[80px]">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {managers.map((manager) => (
                          <TableRow key={manager.id}>
                            {rowCheckbox("managers", manager.id, manager.id === currentUser?.id)}
                            <TableCell className="font-medium">
                              {manager.full_name || "—"}
                            </TableCell>
                            <TableCell>{manager.email}</TableCell>
                            <TableCell>
                              {manager.organizations?.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {manager.organizations.map((org) => (
                                    <Badge key={org.id} variant="outline" className="text-xs">
                                      <Building2 className="h-3 w-3 mr-1" />
                                      {org.name}
                                    </Badge>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-muted-foreground text-sm">—</span>
                              )}
                            </TableCell>
                            <TableCell>
                              {manager.organizations?.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {manager.organizations.map((org) => (
                                    <Badge 
                                      key={org.id} 
                                      variant={org.access_type === "public" ? "secondary" : "outline"}
                                      className="text-xs"
                                    >
                                      {org.access_type === "public" ? <Globe className="h-3 w-3 mr-1" /> : <Lock className="h-3 w-3 mr-1" />}
                                      {org.access_type}
                                    </Badge>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-muted-foreground text-sm">—</span>
                              )}
                            </TableCell>
                            <TableCell>
                              <Badge variant={manager.is_active !== false ? "default" : "secondary"}>
                                {manager.is_active !== false ? "Active" : "Inactive"}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                              {new Date(manager.created_at).toLocaleDateString()}
                            </TableCell>
                            <TableCell>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="icon" className="h-8 w-8">
                                    <MoreHorizontal className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem onClick={() => handleEditUser(manager)}>
                                    <Pencil className="h-4 w-4 mr-2" />
                                    Edit
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem 
                                    onClick={() => handleToggleUserActive(manager.id, !(manager.is_active !== false))}
                                    className={manager.is_active !== false ? "text-destructive" : "text-green-600"}
                                  >
                                    {manager.is_active !== false ? (
                                      <>
                                        <UserX className="h-4 w-4 mr-2" />
                                        Deactivate
                                      </>
                                    ) : (
                                      <>
                                        <UserCheck className="h-4 w-4 mr-2" />
                                        Activate
                                      </>
                                    )}
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                    </>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="smes">
              <Card>
                <CardHeader>
                  <CardTitle>Module Designers</CardTitle>
                  <CardDescription>
                    Module Designers can create and manage learning modules
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {smesLoading ? (
                    <div className="flex justify-center py-8">
                      <Loader2 className="h-6 w-6 animate-spin text-primary" />
                    </div>
                  ) : smes.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      No Module Designers found. Create a Module Designer using the "Create User" button above.
                    </div>
                  ) : (
                    <>
                    {bulkBar("smes", smes)}
                    <Table>
                      <TableHeader>
                        <TableRow>
                          {headCheckbox("smes", smes.filter((u) => u.id !== currentUser?.id).map((u) => u.id))}
                          <TableHead>Name</TableHead>
                          <TableHead>Email</TableHead>
                          <TableHead>Organization</TableHead>
                          <TableHead>Access</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Created</TableHead>
                          <TableHead className="w-[80px]">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {smes.map((sme) => (
                          <TableRow key={sme.id}>
                            {rowCheckbox("smes", sme.id, sme.id === currentUser?.id)}
                            <TableCell className="font-medium">
                              {sme.full_name || "—"}
                            </TableCell>
                            <TableCell>{sme.email}</TableCell>
                            <TableCell>
                              {sme.organizations?.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {sme.organizations.map((org) => (
                                    <Badge key={org.id} variant="outline" className="text-xs">
                                      <Building2 className="h-3 w-3 mr-1" />
                                      {org.name}
                                    </Badge>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-muted-foreground text-sm">—</span>
                              )}
                            </TableCell>
                            <TableCell>
                              {sme.organizations?.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {sme.organizations.map((org) => (
                                    <Badge 
                                      key={org.id} 
                                      variant={org.access_type === "public" ? "secondary" : "outline"}
                                      className="text-xs"
                                    >
                                      {org.access_type === "public" ? <Globe className="h-3 w-3 mr-1" /> : <Lock className="h-3 w-3 mr-1" />}
                                      {org.access_type}
                                    </Badge>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-muted-foreground text-sm">—</span>
                              )}
                            </TableCell>
                            <TableCell>
                              <Badge variant={sme.is_active !== false ? "default" : "secondary"}>
                                {sme.is_active !== false ? "Active" : "Inactive"}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                              {new Date(sme.created_at).toLocaleDateString()}
                            </TableCell>
                            <TableCell>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="icon" className="h-8 w-8">
                                    <MoreHorizontal className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem onClick={() => handleEditUser(sme)}>
                                    <Pencil className="h-4 w-4 mr-2" />
                                    Edit
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem 
                                    onClick={() => handleToggleUserActive(sme.id, !(sme.is_active !== false))}
                                    className={sme.is_active !== false ? "text-destructive" : "text-green-600"}
                                  >
                                    {sme.is_active !== false ? (
                                      <>
                                        <UserX className="h-4 w-4 mr-2" />
                                        Deactivate
                                      </>
                                    ) : (
                                      <>
                                        <UserCheck className="h-4 w-4 mr-2" />
                                        Activate
                                      </>
                                    )}
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                    </>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="sme_experts">
              <Card>
                <CardHeader>
                  <CardTitle>SMEs</CardTitle>
                  <CardDescription>
                    SMEs review and approve modules submitted by Module Designers
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {smeExpertsLoading ? (
                    <div className="flex justify-center py-8">
                      <Loader2 className="h-6 w-6 animate-spin text-primary" />
                    </div>
                  ) : smeExperts.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      No SMEs found. Create an SME using the "Create User" button above.
                    </div>
                  ) : (
                    <>
                    {bulkBar("sme_experts", smeExperts)}
                    <Table>
                      <TableHeader>
                        <TableRow>
                          {headCheckbox("sme_experts", smeExperts.filter((u) => u.id !== currentUser?.id).map((u) => u.id))}
                          <TableHead>Name</TableHead>
                          <TableHead>Email</TableHead>
                          <TableHead>Organization</TableHead>
                          <TableHead>Access</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Created</TableHead>
                          <TableHead className="w-[80px]">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {smeExperts.map((expert) => (
                          <TableRow key={expert.id}>
                            {rowCheckbox("sme_experts", expert.id, expert.id === currentUser?.id)}
                            <TableCell className="font-medium">
                              {expert.full_name || "—"}
                            </TableCell>
                            <TableCell>{expert.email}</TableCell>
                            <TableCell>
                              {expert.organizations?.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {expert.organizations.map((org) => (
                                    <Badge key={org.id} variant="outline" className="text-xs">
                                      <Building2 className="h-3 w-3 mr-1" />
                                      {org.name}
                                    </Badge>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-muted-foreground text-sm">—</span>
                              )}
                            </TableCell>
                            <TableCell>
                              {expert.organizations?.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {expert.organizations.map((org) => (
                                    <Badge 
                                      key={org.id} 
                                      variant={org.access_type === "public" ? "secondary" : "outline"}
                                      className="text-xs"
                                    >
                                      {org.access_type === "public" ? <Globe className="h-3 w-3 mr-1" /> : <Lock className="h-3 w-3 mr-1" />}
                                      {org.access_type}
                                    </Badge>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-muted-foreground text-sm">—</span>
                              )}
                            </TableCell>
                            <TableCell>
                              <Badge variant={expert.is_active !== false ? "default" : "secondary"}>
                                {expert.is_active !== false ? "Active" : "Inactive"}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                              {new Date(expert.created_at).toLocaleDateString()}
                            </TableCell>
                            <TableCell>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="icon" className="h-8 w-8">
                                    <MoreHorizontal className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem onClick={() => handleEditUser(expert)}>
                                    <Pencil className="h-4 w-4 mr-2" />
                                    Edit
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem 
                                    onClick={() => handleToggleUserActive(expert.id, !(expert.is_active !== false))}
                                    className={expert.is_active !== false ? "text-destructive" : "text-green-600"}
                                  >
                                    {expert.is_active !== false ? (
                                      <>
                                        <UserX className="h-4 w-4 mr-2" />
                                        Deactivate
                                      </>
                                    ) : (
                                      <>
                                        <UserCheck className="h-4 w-4 mr-2" />
                                        Activate
                                      </>
                                    )}
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                    </>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="admins">
              <Card>
                <CardHeader>
                  <CardTitle>Administrators</CardTitle>
                  <CardDescription>
                    Admins have full access to all system features
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {adminsLoading ? (
                    <div className="flex justify-center py-8">
                      <Loader2 className="h-6 w-6 animate-spin text-primary" />
                    </div>
                  ) : admins.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      No admins found.
                    </div>
                  ) : (
                    <>
                    {bulkBar("admins", admins)}
                    <Table>
                      <TableHeader>
                        <TableRow>
                          {headCheckbox("admins", admins.filter((u) => u.id !== currentUser?.id).map((u) => u.id))}
                          <TableHead>Name</TableHead>
                          <TableHead>Email</TableHead>
                          <TableHead>Organization</TableHead>
                          <TableHead>Access</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Created</TableHead>
                          <TableHead className="w-[80px]">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {admins.map((admin) => (
                          <TableRow key={admin.id}>
                            {rowCheckbox("admins", admin.id, admin.id === currentUser?.id)}
                            <TableCell className="font-medium">
                              {admin.full_name || "—"}
                            </TableCell>
                            <TableCell>{admin.email}</TableCell>
                            <TableCell>
                              {admin.organizations?.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {admin.organizations.map((org) => (
                                    <Badge key={org.id} variant="outline" className="text-xs">
                                      <Building2 className="h-3 w-3 mr-1" />
                                      {org.name}
                                    </Badge>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-muted-foreground text-sm">—</span>
                              )}
                            </TableCell>
                            <TableCell>
                              {admin.organizations?.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {admin.organizations.map((org) => (
                                    <Badge 
                                      key={org.id} 
                                      variant={org.access_type === "public" ? "secondary" : "outline"}
                                      className="text-xs"
                                    >
                                      {org.access_type === "public" ? <Globe className="h-3 w-3 mr-1" /> : <Lock className="h-3 w-3 mr-1" />}
                                      {org.access_type}
                                    </Badge>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-muted-foreground text-sm">—</span>
                              )}
                            </TableCell>
                            <TableCell>
                              <Badge variant={admin.is_active !== false ? "default" : "secondary"}>
                                {admin.is_active !== false ? "Active" : "Inactive"}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                              {new Date(admin.created_at).toLocaleDateString()}
                            </TableCell>
                            <TableCell>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="icon" className="h-8 w-8">
                                    <MoreHorizontal className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem onClick={() => handleEditUser(admin)}>
                                    <Pencil className="h-4 w-4 mr-2" />
                                    Edit
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem 
                                    onClick={() => handleToggleUserActive(admin.id, !(admin.is_active !== false))}
                                    className={admin.is_active !== false ? "text-destructive" : "text-green-600"}
                                  >
                                    {admin.is_active !== false ? (
                                      <>
                                        <UserX className="h-4 w-4 mr-2" />
                                        Deactivate
                                      </>
                                    ) : (
                                      <>
                                        <UserCheck className="h-4 w-4 mr-2" />
                                        Activate
                                      </>
                                    )}
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                    </>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        ) : managerCanAddTeam ? (
          <Tabs defaultValue="learners" className="space-y-6">
            <TabsList>
              <TabsTrigger value="learners">Learners ({learners.length})</TabsTrigger>
              <TabsTrigger value="team">Team ({team.length})</TabsTrigger>
            </TabsList>
            <TabsContent value="learners">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Learners</CardTitle>
                  <CardDescription>{filteredLearners.length} learners found</CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative w-64">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Search learners..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                  <Button variant="outline" onClick={() => setBulkAddOpen(true)}>
                    <Upload className="h-4 w-4 mr-2" />
                    Bulk Add
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {bulkBar("learners", filteredLearners)}
              <Table>
                <TableHeader>
                  <TableRow>
                    {headCheckbox("learners", filteredLearners.map((l) => l.id))}
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredLearners.map((learner) => (
                    <TableRow key={learner.id}>
                      {rowCheckbox("learners", learner.id)}
                      <TableCell className="font-medium">
                        {learner.full_name || "—"}
                      </TableCell>
                      <TableCell>{learner.email}</TableCell>
                      <TableCell>
                        <Badge variant={learner.is_active ? "default" : "secondary"}>
                          {learner.is_active ? "Active" : "Inactive"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Switch
                            checked={learner.is_active}
                            onCheckedChange={() => handleToggleActive(learner.id, learner.is_active)}
                          />
                          <span className="text-sm text-muted-foreground">
                            {learner.is_active ? "Deactivate" : "Activate"}
                          </span>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-destructive hover:text-destructive"
                            onClick={() => setLearnerToDelete({ id: learner.id, name: learner.full_name || learner.email })}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {filteredLearners.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                        No learners found
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
            </TabsContent>
            <TabsContent value="team">
              <Card>
                <CardHeader>
                  <CardTitle>Team</CardTitle>
                  <CardDescription>
                    Module designers create modules and SME experts approve them and create courses. Everything they make is visible only to your organization.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Email</TableHead>
                        <TableHead>Role</TableHead>
                        <TableHead>Modules made</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {team.map((m) => (
                        <TableRow key={m.id}>
                          <TableCell className="font-medium">{m.full_name || "—"}</TableCell>
                          <TableCell>{m.email}</TableCell>
                          <TableCell><Badge variant="outline">{m.role === "sme" ? "Module designer" : "SME expert"}</Badge></TableCell>
                          <TableCell>{m.module_count}</TableCell>
                          <TableCell><Badge variant={m.is_active ? "default" : "secondary"}>{m.is_active ? "Active" : "Inactive"}</Badge></TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <Switch checked={m.is_active} onCheckedChange={() => toggleTeamActive.mutate({ userId: m.id, isActive: !m.is_active })} />
                              <Button
                                variant="ghost"
                                size="icon"
                                className="text-destructive hover:text-destructive"
                                onClick={() => setLearnerToDelete({ id: m.id, name: m.full_name || m.email })}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                      {team.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                            No team members yet. Use "Add team member" to create a module designer or SME expert.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        ) : (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Learners</CardTitle>
                  <CardDescription>{filteredLearners.length} learners found</CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative w-64">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Search learners..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                  <Button variant="outline" onClick={() => setBulkAddOpen(true)}>
                    <Upload className="h-4 w-4 mr-2" />
                    Bulk Add
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {bulkBar("learners", filteredLearners)}
              <Table>
                <TableHeader>
                  <TableRow>
                    {headCheckbox("learners", filteredLearners.map((l) => l.id))}
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredLearners.map((learner) => (
                    <TableRow key={learner.id}>
                      {rowCheckbox("learners", learner.id)}
                      <TableCell className="font-medium">
                        {learner.full_name || "—"}
                      </TableCell>
                      <TableCell>{learner.email}</TableCell>
                      <TableCell>
                        <Badge variant={learner.is_active ? "default" : "secondary"}>
                          {learner.is_active ? "Active" : "Inactive"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Switch
                            checked={learner.is_active}
                            onCheckedChange={() => handleToggleActive(learner.id, learner.is_active)}
                          />
                          <span className="text-sm text-muted-foreground">
                            {learner.is_active ? "Deactivate" : "Activate"}
                          </span>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-destructive hover:text-destructive"
                            onClick={() => setLearnerToDelete({ id: learner.id, name: learner.full_name || learner.email })}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {filteredLearners.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                        No learners found
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}

        <AlertDialog open={!!learnerToDelete} onOpenChange={() => setLearnerToDelete(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this account?</AlertDialogTitle>
              <AlertDialogDescription>
                This will permanently delete {learnerToDelete?.name}'s account, including their progress, submissions, certificates and anything they created. This cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={() => {
                  if (learnerToDelete) {
                    deleteUser.mutate({ userId: learnerToDelete.id });
                    setLearnerToDelete(null);
                  }
                }}
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <AlertDialog open={!!bulkDelete} onOpenChange={(o) => !o && setBulkDelete(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                Delete {bulkDelete?.users.length} user{bulkDelete?.users.length === 1 ? "" : "s"}?
              </AlertDialogTitle>
              <AlertDialogDescription asChild>
                <div className="space-y-2">
                  <p>
                    This permanently deletes these accounts, including their progress, submissions and certificates.
                    This cannot be undone.
                  </p>
                  <ul className="list-disc pl-5 text-sm max-h-40 overflow-y-auto">
                    {bulkDelete?.users.slice(0, 10).map((u) => (
                      <li key={u.id}>{u.name}</li>
                    ))}
                    {(bulkDelete?.users.length ?? 0) > 10 && <li>…and {(bulkDelete?.users.length ?? 0) - 10} more</li>}
                  </ul>
                </div>
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={() => {
                  if (!bulkDelete) return;
                  const { scope, users } = bulkDelete;
                  bulkDeleteUsers.mutate(
                    { userIds: users.map((u) => u.id) },
                    { onSettled: () => clearSelection(scope) }
                  );
                  setBulkDelete(null);
                }}
              >
                Delete {bulkDelete?.users.length}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <BulkAddLearnersDialog
          open={bulkAddOpen}
          onOpenChange={setBulkAddOpen}
          onSubmit={(users) => bulkCreateUsers.mutate({ users })}
          isSubmitting={bulkCreateUsers.isPending}
        />
        </div>
      </div>
    </AppSidebar>
  );
}
