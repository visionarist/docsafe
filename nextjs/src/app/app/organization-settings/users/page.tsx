"use client";

import React, { useState, useEffect } from "react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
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
import { useGlobal, ROLES } from "@/lib/context/GlobalContext";
import { createSPASassClientAuthenticated as createSPASassClient } from "@/lib/supabase/client";
import { Users, AlertCircle, Trash2, UserPlus, X } from "lucide-react";
import { InviteDialog } from "@/components/InviteDialog";
import { useTranslation } from "react-i18next";

type OrganizationUser = {
  id: string;
  role: "admin" | "advisor" | "customer";
  status: string;
  created_at: string | null;
  profile: {
    id: string;
    email: string;
    fistname: string | null;
    lastname: string | null;
  };
};

type AdvisorListItem = {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  createdAt: string | null;
  isAccepted: boolean;
  acceptedAt: string | null;
  organizationUserId?: string;
  invitationId?: string | null;
};

export default function OrganizationAdvisorsUsersPage() {
  const { user, loading: globalLoading } = useGlobal();
  const { t } = useTranslation();
  const [advisors, setAdvisors] = useState<AdvisorListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>("");
  const [removingUserId, setRemovingUserId] = useState<string | null>(null);
  const [isRemoveDialogOpen, setIsRemoveDialogOpen] = useState(false);
  const [userToRemove, setUserToRemove] = useState<AdvisorListItem | null>(
    null
  );
  const [isAddMemberDialogOpen, setIsAddMemberDialogOpen] = useState(false);
  const [newMemberEmail, setNewMemberEmail] = useState("");
  const [addingMember, setAddingMember] = useState(false);
  const [cancelLoading, setCancelLoading] = useState<string | null>(null);

  useEffect(() => {
    if (user?.organization_id) {
      loadUsers();
    } else if (!globalLoading && user && !user.organization_id) {
      setError(t("app.youAreNotAssociatedWithAnOrganization"));
      setLoading(false);
    }
  }, [user?.organization_id, globalLoading]);

  const loadUsers = async () => {
    if (!user?.organization_id) return;

    try {
      setLoading(true);
      setError("");

      const supabase = await createSPASassClient();
      const { data: usersData, error: usersError } =
        await supabase.getOrganizationUsers(user.organization_id);

      if (usersError) {
        throw new Error(usersError.message || t("app.failedToLoadUsers"));
      }

      const allUsers = usersData || [];
      const activeAdvisors = allUsers.filter(
        (orgUser) => orgUser.role === "advisor"
      ) as OrganizationUser[];

      const advisorList: AdvisorListItem[] = [];

      activeAdvisors.forEach((advisor) => {
        advisorList.push({
          id: advisor.id,
          email: advisor.profile.email,
          firstName: advisor.profile.fistname,
          lastName: advisor.profile.lastname,
          createdAt: advisor.created_at,
          isAccepted: advisor.status === "active",
          acceptedAt: advisor.status === "active" ? advisor.created_at : null,
          organizationUserId: advisor.id,
          invitationId: null,
        });
      });

      // Load pending organization invitations for advisors
      const { data: invitationsData, error: invitationsError } =
        await supabase.getOrganizationInvitations(
          user.organization_id,
          "advisor"
        );

      if (!invitationsError && invitationsData) {
        const pendingInvitations = invitationsData.filter(
          (inv) => !inv.accepted_at
        );

        const invitationByEmail = new Map<string, string>();
        pendingInvitations.forEach((invitation) => {
          if (invitation.email) {
            invitationByEmail.set(invitation.email.toLowerCase(), invitation.id);
          }
        });

        advisorList.forEach((advisor) => {
          if (!advisor.isAccepted) {
            const invId = invitationByEmail.get(advisor.email.toLowerCase());
            if (invId) {
              advisor.invitationId = invId;
            }
          }
        });
      }

      advisorList.sort((a, b) => {
        const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return dateB - dateA;
      });

      setAdvisors(advisorList);
    } catch (err: Error | unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError(t("app.failedToLoadUsers"));
      }
      console.error("Error loading users:", err);
    } finally {
      setLoading(false);
    }
  };

  const closeRemoveDialog = () => {
    setIsRemoveDialogOpen(false);
    setUserToRemove(null);
  };

  const handleRemoveUser = async () => {
    if (
      !user?.organization_id ||
      !userToRemove ||
      !userToRemove.organizationUserId
    )
      return;
    try {
      setRemovingUserId(userToRemove.organizationUserId);
      setError("");

      const response = await fetch("/api/organization/users/remove", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          organizationProfileId: userToRemove.organizationUserId,
          organizationId: user.organization_id,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || t("app.failedToRemoveUser"));
      }

      await loadUsers();
      closeRemoveDialog();
    } catch (err: Error | unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError(t("app.failedToRemoveUser"));
      }
      console.error("Error removing user:", err);
    } finally {
      setRemovingUserId(null);
    }
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return "N/A";
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      });
    } catch {
      return dateString;
    }
  };

  const formatName = (firstname: string | null, lastname: string | null) => {
    const parts = [firstname, lastname].filter(Boolean);
    return parts.length > 0 ? parts.join(" ") : "";
  };

  const handleAddMember = async () => {
    if (!user?.organization_id || !newMemberEmail.trim()) return;

    try {
      setAddingMember(true);
      setError("");

      const response = await fetch("/api/invitations/send", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: newMemberEmail.trim(),
          role: "advisor",
          organizationId: user.organization_id,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || t("app.failedToSendInvitation"));
      }

      setNewMemberEmail("");
      setIsAddMemberDialogOpen(false);

      await loadUsers();
    } catch (err: Error | unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError(t("app.failedToSendInvitation"));
      }
      console.error("Error sending invitation:", err);
    } finally {
      setAddingMember(false);
    }
  };

  const closeAddMemberDialog = () => {
    setIsAddMemberDialogOpen(false);
    setNewMemberEmail("");
    setError("");
  };

  const canAccess = user?.role === ROLES.ADMIN || user?.role === ROLES.ADVISOR;

  const canRemoveUser = (targetAdvisor: AdvisorListItem) => {
    if (!canAccess) return false;
    if (!targetAdvisor.isAccepted || !targetAdvisor.organizationUserId)
      return false;
    if (user?.role === ROLES.ADMIN) return true;
    return false;
  };

  const handleCancelInvitation = async (invitationId: string) => {
    if (!user?.organization_id) return;

    try {
      setCancelLoading(invitationId);
      setError("");

      const response = await fetch("/api/invitations/cancel-organization", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          invitationId,
          organizationId: user.organization_id,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to cancel invitation");
      }

      await loadUsers();
    } catch (err: Error | unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError(t("app.failedToCancelInvitation"));
      }
      console.error("Error canceling invitation:", err);
    } finally {
      setCancelLoading(null);
    }
  };

  if (globalLoading || loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="flex items-center gap-2">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
        </div>
      </div>
    );
  }

  if (!globalLoading && user && !canAccess) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" />
        <AlertDescription>
          <strong>{t("app.accessDenied")}</strong>
          <br />
          {t("app.youDoNotHavePermissionToViewOrganizationUsers")}
          <br />
          <span className="text-xs mt-2 block">
            {t("app.yourCurrentRole")}:{" "}
            <strong>{user.role || t("app.notAssigned")}</strong>
          </span>
        </AlertDescription>
      </Alert>
    );
  }

  if (error && advisors.length === 0) {
    return (
      <Card>
        <CardContent className="pt-6">
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <AlertDialog
        open={isRemoveDialogOpen}
        onOpenChange={(open) => {
          setIsRemoveDialogOpen(open);
          if (!open) {
            setUserToRemove(null);
          }
        }}
      >
        <AlertDialogContent
          onKeyDown={(e) => {
            if (e.key === "Enter" && !removingUserId) {
              e.preventDefault();
              void handleRemoveUser();
            }
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{t("app.removeUser")}</AlertDialogTitle>
            <AlertDialogDescription>
              {userToRemove ? (
                <>
                  {t("app.areYouSureYouWantToRemove")}{" "}
                  <span className="font-semibold">{userToRemove.email}</span>{" "}
                  {t("app.fromThisOrganization")}?{" "}
                  {t(
                    "app.theyWillImmediatelyLoseAccessToAllOrganizationResources"
                  )}
                </>
              ) : (
                t("app.areYouSureYouWantToRemoveThisUserFromTheOrganization")
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                closeRemoveDialog();
              }}
              disabled={!!removingUserId}
            >
              {t("app.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleRemoveUser}
              disabled={!!removingUserId}
            >
              {removingUserId ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" />
                </>
              ) : (
                t("app.remove")
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <InviteDialog
        open={isAddMemberDialogOpen}
        onOpenChange={(open) => {
          if (!open) {
            closeAddMemberDialog();
          } else {
            setIsAddMemberDialogOpen(true);
          }
        }}
        role="advisor"
        email={newMemberEmail}
        onEmailChange={setNewMemberEmail}
        loading={addingMember}
        error={error}
        onSubmit={handleAddMember}
      />
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2 mb-2">
                  <Users className="h-5 w-5" />
                  {t("app.advisorsManagement")}
                </CardTitle>
                <CardDescription>
                  {t("app.viewAllAdvisorsInYourOrganization")}
                </CardDescription>
              </div>
              {canAccess && (
                <Button
                  onClick={() => setIsAddMemberDialogOpen(true)}
                  className="flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white"
                >
                  <UserPlus className="h-4 w-4" />
                  {t("app.inviteAdvisor")}
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {error && (
              <Alert variant="destructive" className="mb-4">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            {advisors.length === 0 ? (
              <div className="text-center py-12">
                <Users className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                <p className="text-gray-500 text-sm">
                  {t("app.noAdvisorsFoundInThisOrganization")}
                </p>
              </div>
            ) : (
              <div className="rounded-lg border border-gray-200 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="bg-gray-50 border-b border-gray-200">
                        <th className="text-left py-4 px-6 text-xs font-semibold text-gray-700 uppercase tracking-wider">
                          {t("app.emailAddress")}
                        </th>
                        <th className="text-left py-4 px-6 text-xs font-semibold text-gray-700 uppercase tracking-wider">
                          {t("app.fullName")}
                        </th>
                        <th className="text-left py-4 px-6 text-xs font-semibold text-gray-700 uppercase tracking-wider">
                          {t("app.dateAdded")}
                        </th>
                        <th className="text-left py-4 px-6 text-xs font-semibold text-gray-700 uppercase tracking-wider">
                          {t("app.status")}
                        </th>
                        {canAccess && (
                          <th className="text-left py-4 px-6 text-xs font-semibold text-gray-700 uppercase tracking-wider">
                            {t("app.actions")}
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {advisors.map((advisor, index) => (
                        <tr
                          key={advisor.id}
                          className={`transition-colors ${
                            index % 2 === 0 ? "bg-white" : "bg-gray-50/50"
                          } hover:bg-primary-50/50`}
                        >
                          <td className="py-4 px-6 whitespace-nowrap">
                            <div className="text-sm font-medium text-gray-900">
                              {advisor.email}
                            </div>
                          </td>
                          <td className="py-4 px-6 whitespace-nowrap">
                            <div className="text-sm text-gray-900">
                              {formatName(
                                advisor.firstName,
                                advisor.lastName
                              ) || "-"}
                            </div>
                          </td>
                          <td className="py-4 px-6 whitespace-nowrap">
                            <div className="text-sm text-gray-600">
                              {formatDate(advisor.createdAt)}
                            </div>
                          </td>
                          <td className="py-4 px-6 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                                advisor.isAccepted
                                  ? "bg-green-50 text-green-700"
                                  : "bg-yellow-50 text-yellow-700"
                              }`}
                            >
                              {advisor.isAccepted
                                ? t("app.accepted")
                                : t("app.pending")}
                            </span>
                          </td>
                          {canAccess && (
                            <td className="py-4 px-6 whitespace-nowrap">
                              <div className="flex items-center gap-3">
                                {!advisor.isAccepted && advisor.invitationId && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() =>
                                      handleCancelInvitation(advisor.invitationId!)
                                    }
                                    disabled={
                                      cancelLoading === advisor.invitationId
                                    }
                                    className="h-8 w-8 p-0 text-orange-600 hover:text-orange-700 hover:bg-orange-50"
                                    title={t("app.cancelInvitation")}
                                  >
                                    {cancelLoading === advisor.invitationId ? (
                                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-orange-600" />
                                    ) : (
                                      <X className="h-4 w-4" />
                                    )}
                                  </Button>
                                )}
                                {canRemoveUser(advisor) && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => {
                                      setUserToRemove(advisor);
                                      setIsRemoveDialogOpen(true);
                                    }}
                                    disabled={
                                      removingUserId ===
                                      advisor.organizationUserId
                                    }
                                    className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                                  >
                                    {removingUserId ===
                                    advisor.organizationUserId ? (
                                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary-600" />
                                    ) : (
                                      <Trash2 className="h-4 w-4" />
                                    )}
                                  </Button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
