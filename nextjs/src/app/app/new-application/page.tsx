"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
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
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, AlertCircle, ArrowLeft, CheckCircle } from "lucide-react";
import Link from "next/link";
import { Database } from "@/lib/types";
import { useTranslation } from "react-i18next";

type NewApplication = Database["public"]["Tables"]["applications"]["Insert"];
type ApplicationTypeRow =
  Database["public"]["Tables"]["application_types"]["Row"];

type Advisor = {
  id: string;
  email: string;
  fistname: string | null;
  lastname: string | null;
};

export default function NewApplicationPage() {
  const router = useRouter();
  const { t } = useTranslation();
  const { user, loading: globalLoading } = useGlobal();
  const [formLoading, setFormLoading] = useState(false);
  const [error, setError] = useState<string>("");
  const [success, setSuccess] = useState(false);
  const [title, setTitle] = useState<string>("");
  const [description, setDescription] = useState<string>("");
  const [advisors, setAdvisors] = useState<Advisor[]>([]);
  const [selectedAdvisorId, setSelectedAdvisorId] = useState<string>("");
  const [loadingAdvisors, setLoadingAdvisors] = useState(false);
  const [applicationTypes, setApplicationTypes] = useState<
    ApplicationTypeRow[]
  >([]);
  const [selectedApplicationTypeId, setSelectedApplicationTypeId] =
    useState<string>("");
  const [loadingApplicationTypes, setLoadingApplicationTypes] = useState(false);
  const isAdmin = user?.role === ROLES.ADMIN;

  const canCreate = user?.role === ROLES.ADVISOR || user?.role === ROLES.ADMIN;

  useEffect(() => {
    const fetchAdvisors = async () => {
      if (!isAdmin || !user?.organization_id) return;

      try {
        setLoadingAdvisors(true);
        const supabase = await createSPASassClient();
        const { data, error: advisorsError } =
          await supabase.getOrganizationAdvisors(user.organization_id);

        if (advisorsError) {
          console.error("Error fetching advisors:", advisorsError);
          return;
        }

        if (data) {
          setAdvisors(data);
        }
      } catch (err) {
        console.error("Error fetching advisors:", err);
      } finally {
        setLoadingAdvisors(false);
      }
    };

    fetchAdvisors();
  }, [isAdmin, user?.organization_id]);

  useEffect(() => {
    const fetchApplicationTypes = async () => {
      if (!user?.organization_id) return;
  
      try {
        setLoadingApplicationTypes(true);
        const supabase = await createSPASassClient();
        const { data, error: typesError } =
          await supabase.getApplicationTypes(user.organization_id);
  
        if (typesError) {
          console.error("Error fetching application types:", typesError);
          return;
        }
  
        if (data) {
          setApplicationTypes(data);
        }
      } catch (err) {
        console.error("Error fetching application types:", err);
      } finally {
        setLoadingApplicationTypes(false);
      }
    };
  
    fetchApplicationTypes();
  }, [user?.organization_id]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!title.trim()) {
      setError(t("app.titleIsRequired"));
      return;
    }

    if (!user?.id) {
      setError(t("app.userInformationIsMissing"));
      return;
    }

    if (!user?.organization_id) {
      setError(t("app.youAreNotAssociatedWithAnOrganization"));
      return;
    }

    if (!canCreate) {
      setError(t("app.youDoNotHavePermissionToCreateApplications"));
      return;
    }

    try {
      setFormLoading(true);
      setError("");
      const ownerId = selectedAdvisorId ? selectedAdvisorId : user.id;

      const supabase = await createSPASassClient();
      const typeId = applicationTypes.length <= 1
        ? (applicationTypes[0]?.id ?? null)
        : (selectedApplicationTypeId || null);

      const newApplication: NewApplication = {
        title: title.trim(),
        description: description.trim() || null,
        organization_id: user.organization_id,
        created_by: user.id,
        owner_id: ownerId,
        application_type_id: typeId,
      };

      const { data: created, error: supabaseError } = await supabase.createApplication(
        newApplication
      );

      if (supabaseError) {
        throw supabaseError;
      }

      setSuccess(true);
      setTitle("");
      setDescription("");
      setSelectedAdvisorId("");

      setTimeout(() => {
        router.push(created?.id ? `/app/applications/${created.id}` : "/app");
      }, 1500);
    } catch (err: any) {
      setError(err.message || t("app.failedToCreateApplication"));
      console.error("Error creating application:", err);
    } finally {
      setFormLoading(false);
    }
  };

  if (globalLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  if (!canCreate) {
    return (
      <div className="space-y-6 p-6">
        <Card>
          <CardHeader>
            <CardTitle>{t("app.accessDenied")}</CardTitle>
            <CardDescription>
              {t("app.youDoNotHavePermissionToCreateApplications")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/app">
              <Button variant="outline">
                <ArrowLeft className="h-4 w-4 mr-2" />
                {t("app.backToApplications")}
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center gap-4">
        <Link href="/app">
          <Button variant="outline" size="icon">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold">
            {t("app.createNewApplication")}
          </h1>
          <p className="text-muted-foreground">
            {t("app.fillInTheDetailsToCreateANewApplication")}
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("app.applicationDetails")}</CardTitle>
          <CardDescription>
            {t("app.enterTheInformationForTheNewApplication")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {error && (
            <Alert variant="destructive" className="mb-6">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {success && (
            <Alert className="mb-6 border-green-200 bg-green-50">
              <CheckCircle className="h-4 w-4 text-green-600" />
              <AlertDescription className="text-green-800">
                {t("app.applicationCreatedSuccessfully")}
              </AlertDescription>
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="title" className="text-sm font-medium">
                {t("app.title")} <span className="text-red-500">*</span>
              </label>
              <Input
                id="title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t("app.enterApplicationTitle")}
                required
                disabled={formLoading || success}
              />
            </div>

            {applicationTypes.length > 1 && (
              <div className="space-y-2">
                <label htmlFor="applicationType" className="text-sm font-medium">
                  {t("app.applicationType")}
                </label>
                {loadingApplicationTypes ? (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {t("app.loadingApplicationTypes")}
                  </div>
                ) : (
                  <select
                    id="applicationType"
                    value={selectedApplicationTypeId}
                    onChange={(e) => setSelectedApplicationTypeId(e.target.value)}
                    disabled={formLoading || success}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <option value="">
                      {t("app.selectApplicationType")}
                    </option>
                    {applicationTypes.map((type) => (
                      <option key={type.id} value={type.id}>
                        {type.category} - {type.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            <div className="space-y-2">
              <label htmlFor="description" className="text-sm font-medium">
                {t("app.description")}
              </label>
              <Textarea
                id="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t("app.enterApplicationDescriptionOptional")}
                rows={5}
                disabled={formLoading || success}
              />
            </div>

            {isAdmin && advisors.length > 1 && (
              <div className="space-y-2">
                <label htmlFor="advisor" className="text-sm font-medium">
                  {t("app.owner")} ({t("app.advisor")})
                </label>
                {loadingAdvisors ? (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {t("app.loadingAdvisors")}
                  </div>
                ) : (
                  <select
                    id="advisor"
                    value={selectedAdvisorId}
                    onChange={(e) => setSelectedAdvisorId(e.target.value)}
                    disabled={formLoading || success}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <option value="">{t("app.selectAnAdvisor")}</option>
                    {advisors.map((advisor) => {
                      const displayName =
                        advisor.fistname || advisor.lastname
                          ? `${advisor.fistname || ""} ${
                              advisor.lastname || ""
                            }`.trim()
                          : advisor.email;
                      return (
                        <option key={advisor.id} value={advisor.id}>
                          {displayName} ({advisor.email})
                        </option>
                      );
                    })}
                  </select>
                )}
                <p className="text-xs text-muted-foreground">
                  {t(
                    "app.selectAnAdvisorFromYourOrganizationToBeTheOwnerOfThisApplicationIfNotSelectedYouWillBeTheOwner"
                  )}
                </p>
              </div>
            )}

            <div className="flex items-center justify-between pt-4">
              <Link href="/app">
                <Button
                  type="button"
                  variant="outline"
                  disabled={formLoading || success}
                >
                  {t("app.cancel")}
                </Button>
              </Link>
              <Button
                type="submit"
                disabled={formLoading || success || !title.trim()}
                className="bg-primary-600 text-white hover:bg-primary-700"
              >
                {formLoading && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                {success ? t("app.created") : t("app.createApplication")}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
