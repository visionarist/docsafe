"use client";
import React, { useState, useEffect } from "react";
import { useGlobal, ROLES } from "@/lib/context/GlobalContext";
import { createSPASassClientAuthenticated as createSPASassClient } from "@/lib/supabase/client";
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
import {
  CalendarDays,
  FilePlus,
  Loader2,
  AlertCircle,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { Database } from "@/lib/types";
import { useTranslation } from "react-i18next";

type Application = Database["public"]["Tables"]["applications"]["Row"];
type ApplicationType = Database["public"]["Tables"]["application_types"]["Row"];

type Advisor = {
  id: string;
  profile_id: string;
  email: string;
  fistname: string | null;
  lastname: string | null;
};

export default function DashboardContent() {
  const { t } = useTranslation();
  const { loading, user } = useGlobal();
  const [applications, setApplications] = useState<Application[]>([]);
  const [allApplications, setAllApplications] = useState<Application[]>([]);
  const [advisors, setAdvisors] = useState<Advisor[]>([]);
  const [applicationTypes, setApplicationTypes] = useState<ApplicationType[]>([]);
  const [selectedAdvisorId, setSelectedAdvisorId] = useState<string>("all");
  const [selectedApplicationTypeId, setSelectedApplicationTypeId] = useState<string>("all");
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<
    "all" | "open" | "archived"
  >("all");
  const [loadingApplications, setLoadingApplications] =
    useState<boolean>(false);
  const [initialLoading, setInitialLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>("");
  const [deleteDialogOpen, setDeleteDialogOpen] = useState<boolean>(false);
  const [applicationPendingDeletion, setApplicationPendingDeletion] =
    useState<Application | null>(null);
  const [deleteLoading, setDeleteLoading] = useState<boolean>(false);

  const canManageApplications =
    user?.role === ROLES.ADVISOR || user?.role === ROLES.ADMIN;
  
  useEffect(() => {
    if (user?.organization_id) {
      loadApplications();
      loadAdvisors();
      loadApplicationTypes();
    } else if (user && !user.organization_id) {
      setInitialLoading(false);
      setError(
        "You are not associated with an organization. Please contact your administrator."
      );
    }
  }, [user?.organization_id, user]);

  useEffect(() => {
    let filtered = allApplications;

    if (selectedAdvisorId !== "all") {
      filtered = filtered.filter((app) => app.owner_id === selectedAdvisorId);
    }

    if (selectedApplicationTypeId !== "all") {
      filtered = filtered.filter(
        (app) => app.application_type_id === selectedApplicationTypeId
      );
    }

    if (selectedStatusFilter !== "all") {
      filtered = filtered.filter(
        (app) => (app.status || "open") === selectedStatusFilter
      );
    }

    setApplications(filtered);
  }, [
    selectedAdvisorId,
    selectedApplicationTypeId,
    selectedStatusFilter,
    allApplications,
  ]);

  const loadApplications = async (): Promise<void> => {
    if (!user?.organization_id) {
      setInitialLoading(false);
      return;
    }

    try {
      const isFirstLoad = initialLoading;
      if (!isFirstLoad) setLoadingApplications(true);

      const supabase = await createSPASassClient();
      const { data, error: supabaseError } = await supabase.getApplications(
        user.organization_id,
        1,
        100
      );

      if (supabaseError) throw supabaseError;
      const apps = data || [];
      setAllApplications(apps);
    } catch (err: any) {
      setError(err.message || "Failed to load applications");
      console.error("Error loading applications:", err);
    } finally {
      setLoadingApplications(false);
      setInitialLoading(false);
    }
  };

  const loadAdvisors = async (): Promise<void> => {
    if (!user?.organization_id) return;

    try {
      const supabase = await createSPASassClient();
      const { data, error } = await supabase.getOrganizationUsers(
        user.organization_id
      );

      if (error) {
        console.error("Error loading advisors:", error);
        return;
      }

      const advisorUsers = (data || [])
        .filter((orgUser) => (orgUser.role === "advisor" || orgUser.role === "admin") && orgUser.profile.id !== user?.id)
        .map((orgUser) => ({
        id: orgUser.profile.id,
        profile_id: orgUser.profile.id,
        email: orgUser.profile.email,
        fistname: orgUser.profile.fistname,
        lastname: orgUser.profile.lastname,
      }));

      setAdvisors(advisorUsers);
    } catch (err: any) {
      console.error("Error loading advisors:", err);
    }
  };

  const loadApplicationTypes = async (): Promise<void> => {
    if (!user?.organization_id) return;
  
    try {
      const supabase = await createSPASassClient();
      const { data, error } = await supabase.getApplicationTypes(
        user.organization_id
      );
  
      if (error) {
        console.error("Error loading application types:", error);
        return;
      }
  
      setApplicationTypes(data || []);
    } catch (err: any) {
      console.error("Error loading application types:", err);
    }
  };

  const getDaysSinceRegistration = () => {
    if (!user?.registered_at) return 0;
    const today = new Date();
    const diffTime = Math.abs(today.getTime() - user.registered_at.getTime());
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  };

  const requestDelete = (application: Application) => {
    setApplicationPendingDeletion(application);
    setDeleteDialogOpen(true);
  };

  const handleDelete = async () => {
    if (!applicationPendingDeletion) {
      setDeleteDialogOpen(false);
      setApplicationPendingDeletion(null);
      return;
    }

    try {
      setDeleteLoading(true);
      setError("");

      const response = await fetch(
        `/api/applications/${applicationPendingDeletion.id}`,
        {
          method: "DELETE",
        }
      );

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body?.message || "Failed to delete application.");
      }

      setAllApplications((prev) =>
        prev.filter((app) => app.id !== applicationPendingDeletion.id)
      );
      setApplications((prev) =>
        prev.filter((app) => app.id !== applicationPendingDeletion.id)
      );
    } catch (err) {
      console.error("Delete failed", err);
      setError(
        err instanceof Error ? err.message : "Failed to delete application."
      );
    } finally {
      setDeleteLoading(false);
      setDeleteDialogOpen(false);
      setApplicationPendingDeletion(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  const daysSinceRegistration = getDaysSinceRegistration();
  const capitalize = (str?: string) => str ? str[0].toUpperCase() + str.slice(1).toLowerCase() : "";
  return (
    <div className="space-y-6 p-6">
      <Card>
        <CardHeader>
          <CardTitle>{t("app.hello")}, {user?.email?.split("@")[0]}! 👋</CardTitle>
          <CardDescription className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4" />
            {t("app.daysSinceRegistration", { days: daysSinceRegistration })}
          </CardDescription>
        </CardHeader>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>{t("app.myApplications")}</CardTitle>
            <CardDescription>{t("app.viewAndManageApplications")}</CardDescription>
          </div>
          {canManageApplications && (
            <Link href="/app/new-application">
              <Button className="bg-primary-600 text-white hover:bg-primary-700">
                <FilePlus className="h-4 w-4 mr-2" />
                {t("app.newApplication")}
              </Button>
            </Link>
          )}
        </CardHeader>
          <CardContent>
          <div className="flex flex-col sm:flex-row gap-4 justify-end w-full mb-6">
            <div className="flex flex-col gap-1">
              <label htmlFor="status-filter" className="text-sm font-medium">
                {t("app.filterByApplicationStatus")}
              </label>
              <select
                id="status-filter"
                value={selectedStatusFilter}
                onChange={(e) =>
                  setSelectedStatusFilter(
                    e.target.value as "all" | "open" | "archived"
                  )
                }
                className="flex md:w-auto w-full cursor-pointer px-3 py-2 border rounded-md bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary-600 focus:border-transparent"
              >
                <option value="all">{t("app.all")}</option>
                <option value="open">{t("app.applicationStatusOpen")}</option>
                <option value="archived">
                  {t("app.applicationStatusArchived")}
                </option>
              </select>
            </div>
            {canManageApplications && applicationTypes.length > 0 && (
              <div className="flex flex-col gap-1">
                <label htmlFor="application-type-filter" className="text-sm font-medium">
                  {t("app.applicationType")}
                </label>
                <select
                  id="application-type-filter"
                  value={selectedApplicationTypeId}
                  onChange={(e) => setSelectedApplicationTypeId(e.target.value)}
                  className="flex md:w-auto w-full cursor-pointer px-3 py-2 border rounded-md bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary-600 focus:border-transparent"
                >
                  <option value="all">{t("app.all")}</option>
                  {applicationTypes.map((type) => (
                    <option key={type.id} value={type.id}>
                      {type.category} - {type.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {canManageApplications && (
              <div className="flex flex-col gap-1">
                <label htmlFor="advisor-filter" className="text-sm font-medium">
                  {t("app.applicationOwner")}
                </label>
                <select
                  id="advisor-filter"
                  value={selectedAdvisorId}
                  onChange={(e) => setSelectedAdvisorId(e.target.value)}
                  className="flex md:w-auto w-full cursor-pointer px-3 py-2 border rounded-md bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary-600 focus:border-transparent"
                >
                  <option value="all">{t("app.all")}</option>
                  {user?.id && (
                    <option value={user.id}>{t("app.me")}</option>
                  )}
                  {advisors.map((advisor) => {
                      const firstname = capitalize(advisor.fistname || "");
                      const lastname = capitalize(advisor.lastname || "");

                      const displayName =
                        firstname || lastname
                          ? `${firstname} ${lastname}`.trim()
                          : advisor.email.split("@")[0];

                      return (
                        <option key={advisor.id} value={advisor.id}>
                          {displayName}
                        </option>
                      );
                    })}
                </select>
              </div>
            )}
          </div>
          {error && (
            <Alert variant="destructive" className="mb-6">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {initialLoading ? (
            <div className="flex justify-center items-center min-h-[200px]">
              <div className="flex items-center gap-2">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
              </div>
            </div>
          ) : (
            <div className="space-y-3 relative">
              {loadingApplications && (
                <div className="absolute inset-0 bg-background/50 flex items-center justify-center backdrop-blur-sm z-10">
                  <Loader2 className="h-8 w-8 animate-spin text-primary-600" />
                </div>
              )}

              {applications.length === 0 ? (
                <div className="text-center py-8">
                  <p className="text-muted-foreground mb-4">
                    {t("app.noApplicationsFound")}
                  </p>
                  {canManageApplications && (
                    <Link href="/app/new-application">
                      <Button variant="outline">
                        <FilePlus className="h-4 w-4 mr-2" />
                        {t("app.createYourFirstApplication")}
                      </Button>
                    </Link>
                  )}
                </div>
              ) : (
                applications.map((application) => (
                  <div
                    key={application.id}
                    className="p-4 border rounded-lg bg-card hover:bg-gray-50 transition-colors"
                  >
                    <div className="flex items-start justify-between items-center gap-4">
                      <Link
                        href={`/app/applications/${application.id}`}
                        className="flex-1 min-w-0"
                      >
                        <div>
                          <h3 className="font-medium text-lg mb-1 flex items-center gap-2 flex-wrap">
                            {application.title}
                            {application.status === "archived" && (
                              <span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200">
                                {t("app.applicationStatusArchived")}
                              </span>
                            )}
                          </h3>
                          {application.description && (
                            <p className="mt-1 text-sm text-muted-foreground line-clamp-2">
                              {application.description}
                            </p>
                          )}
                          <div className="mt-2 flex items-center gap-4 text-xs text-muted-foreground">
                            {(() => {
                              if (application.owner_id === user?.id) {
                                return <span>{t("app.me")}</span>;
                              }
                              const advisor = advisors.find(
                                (a) => a.id === application.owner_id
                              );
                              if (advisor) {
                                const advisorName =
                                  advisor.fistname || advisor.lastname
                                    ? `${advisor.fistname || ""} ${
                                        advisor.lastname || ""
                                      }`.trim()
                                    : advisor.email.split("@")[0];
                                return (
                                  <span>
                                    {advisorName} / {advisor.email}
                                  </span>
                                );
                              }
                              return null;
                            })()}
                            {application.created_at && (
                              <span>
                                {t("app.created")}:{" "}
                                {new Date(
                                  application.created_at
                                ).toLocaleDateString()}
                              </span>
                            )}
                            {application.updated_at &&
                              application.created_at &&
                              application.updated_at !==
                                application.created_at && (
                                <span>
                                  {t("app.updated")}:{" "}
                                  {new Date(
                                    application.updated_at
                                  ).toLocaleDateString()}
                                </span>
                              )}
                          </div>
                        </div>
                      </Link>
                      {canManageApplications && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={(e) => {
                            e.preventDefault();
                            requestDelete(application);
                          }}
                          title={t("app.deleteApplication")}
                          className="text-red-600 hover:text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <AlertDialog
        open={deleteDialogOpen}
        onOpenChange={(open) => {
          if (!open && deleteLoading) {
            return;
          }
          setDeleteDialogOpen(open);
        }}
      >
        <AlertDialogContent
          onKeyDown={(e) => {
            if (e.key === "Enter" && !deleteLoading) {
              e.preventDefault();
              void handleDelete();
            }
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{t("app.deleteApplication")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("app.thisActionCannotBeUndone")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteLoading}>
              {t("app.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void handleDelete();
              }}
              className="bg-red-600 hover:bg-red-700"
              disabled={deleteLoading}
            >
              {deleteLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <span>{t("app.delete")}</span>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
