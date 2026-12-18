"use client";

import React, { useState, useEffect } from "react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";
import { useGlobal, ROLES } from "@/lib/context/GlobalContext";
import { createSPASassClientAuthenticated as createSPASassClient } from "@/lib/supabase/client";
import {
  ORG_STORAGE_QUOTA_BYTES,
  ORG_STORAGE_QUOTA_GIB,
  formatUsedStorageBytes,
  parseRpcBigint,
} from "@/lib/organizationStorageUsage";
import { Building2, CheckCircle, AlertCircle, Loader2, HardDrive } from "lucide-react";
import { Database } from "@/lib/types";
import { useTranslation } from "react-i18next";
import { getOrganizationSetting } from "@/lib/utils";

type Organization = Database["public"]["Tables"]["organizations"]["Row"];

const MIN_NAME_LENGTH = 3;

export default function OrganizationGeneralPage() {
  const {
    user,
    loading: globalLoading,
    organization: globalOrganization,
    refreshOrganization,
  } = useGlobal();
  const { t, i18n } = useTranslation();
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>("");

  const [name, setName] = useState<string>("");
  const [description, setDescription] = useState<string>("");
  const [contactEmail, setContactEmail] = useState<string>("");
  const [contactPhone, setContactPhone] = useState<string>("");
  const [logo, setLogo] = useState<string>("");

  const [nameError, setNameError] = useState<string>("");
  const [logoError, setLogoError] = useState<string>("");

  const [saving, setSaving] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string>("");
  const [saveSuccess, setSaveSuccess] = useState<string>("");
  const [storageBytes, setStorageBytes] = useState<number | null>(null);
  const [storageLoading, setStorageLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const orgId = user?.organization_id;
    if (!orgId) {
      setStorageBytes(null);
      return;
    }

    (async () => {
      setStorageLoading(true);
      try {
        const supabase = await createSPASassClient();
        const { data, error } = await supabase.getOrganizationStorageUsedBytes(orgId);
        if (cancelled) return;
        if (error) {
          setStorageBytes(null);
          return;
        }
        setStorageBytes(parseRpcBigint(data));
      } finally {
        if (!cancelled) setStorageLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user?.organization_id]);

  useEffect(() => {
    if (user?.organization_id) {
      loadOrganization();
    } else if (!globalLoading && user && !user.organization_id) {
      setError(t("app.youAreNotAssociatedWithAnOrganization"));
      setLoading(false);
    }
  }, [user?.organization_id, globalLoading]);

  useEffect(() => {
    if (
      globalOrganization &&
      (!organization ||
        globalOrganization.updated_at !== organization.updated_at)
    ) {
      setOrganization(globalOrganization);
      setName(globalOrganization.name || "");
      setDescription(globalOrganization.description || "");
      setContactEmail(
        getOrganizationSetting(globalOrganization.settings, "contactEmail"),
      );
      setContactPhone(
        getOrganizationSetting(globalOrganization.settings, "contactPhone"),
      );
      setLogo(getOrganizationSetting(globalOrganization.settings, "logo"));
    }
  }, [globalOrganization, organization]);

  const loadOrganization = async () => {
    if (!user?.organization_id) return;

    try {
      setLoading(true);
      setError("");

      const supabase = await createSPASassClient();
      const { data, error: orgError } = await supabase.getOrganization(
        user.organization_id,
      );

      if (orgError) {
        throw new Error(orgError.message || t("app.failedToLoadOrganization"));
      }

      if (!data) {
        throw new Error(t("app.organizationNotFound"));
      }

      setOrganization(data);
      setName(data.name || "");
      setDescription(data.description || "");
      setContactEmail(getOrganizationSetting(data.settings, "contactEmail"));
      setContactPhone(getOrganizationSetting(data.settings, "contactPhone"));
      setLogo(getOrganizationSetting(data.settings, "logo"));
    } catch (err: Error | unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError(t("app.failedToLoadOrganizationInformation"));
      }
      console.error("Error loading organization:", err);
    } finally {
      setLoading(false);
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
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return dateString;
    }
  };

  const validateName = (value: string): string => {
    const trimmed = value.trim();
    if (!trimmed) {
      return t("app.organizationNameIsRequired");
    }
    if (trimmed.length < MIN_NAME_LENGTH) {
      return t("app.organizationNameMustBeAtLeastCharactersLong", {
        length: MIN_NAME_LENGTH,
      });
    }
    return "";
  };

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setName(value);
    if (nameError) {
      const error = validateName(value);
      setNameError(error);
    }
  };

  const handleNameBlur = () => {
    const error = validateName(name);
    setNameError(error);
  };

  const handleDescriptionChange = (
    e: React.ChangeEvent<HTMLTextAreaElement>,
  ) => {
    const value = e.target.value;
    setDescription(value);
  };

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setLogoError(t("app.invalidLogoFile"));
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result?.toString() || "";
      setLogo(result);
      setLogoError("");
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveLogo = () => {
    setLogo("");
    setLogoError("");
  };

  const validateForm = (): boolean => {
    const nameErr = validateName(name);
    setNameError(nameErr);

    return !nameErr;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();

    setSaveError("");
    setSaveSuccess("");

    if (!validateForm()) {
      setSaveError(t("app.pleaseFixTheValidationErrorsBeforeSaving"));
      return;
    }

    if (!user?.organization_id) {
      setSaveError(t("app.youAreNotAssociatedWithAnOrganization"));
      return;
    }

    const canSave = user?.role === ROLES.ADMIN || user?.role === ROLES.ADVISOR;
    if (!canSave) {
      setSaveError(t("app.youDoNotHavePermissionToUpdateOrganizationSettings"));
      return;
    }

    if (!organization) {
      setSaveError(t("app.organizationDataNotLoaded"));
      return;
    }

    setSaving(true);

    try {
      const updatedSettings = {
        ...(organization.settings && typeof organization.settings === "object"
          ? (organization.settings as Record<string, unknown>)
          : {}),
        logo: logo || null,
        contactEmail: contactEmail.trim() || null,
        contactPhone: contactPhone.trim() || null,
      };
      const supabase = await createSPASassClient();
      const { data, error: updateError } = await supabase.updateOrganization(
        user.organization_id,
        {
          name: name.trim(),
          description: description.trim() || null,
          settings: updatedSettings,
        },
      );

      if (updateError) {
        throw new Error(
          updateError.message || t("app.failedToUpdateOrganization"),
        );
      }

      if (!data) {
        throw new Error(t("app.organizationUpdateFailed"));
      }

      setOrganization(data);
      setSaveSuccess(t("app.organizationInformationUpdatedSuccessfully"));
      setContactEmail(getOrganizationSetting(data.settings, "contactEmail"));
      setContactPhone(getOrganizationSetting(data.settings, "contactPhone"));
      setLogo(getOrganizationSetting(data.settings, "logo"));
      await refreshOrganization();

      setTimeout(() => {
        setSaveSuccess("");
      }, 5000);
    } catch (err: Error | unknown) {
      if (err instanceof Error) {
        setSaveError(err.message);
      } else {
        setSaveError(t("app.failedToUpdateOrganization"));
      }
      console.error("Error updating organization:", err);
    } finally {
      setSaving(false);
    }
  };

  const canAccess = user?.role === ROLES.ADMIN || user?.role === ROLES.ADVISOR;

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
          {t("app.youDoNotHavePermissionToAccessOrganizationSettings")}
          <br />
          <span className="text-xs mt-2 block">
            {t("app.yourCurrentRole")}:{" "}
            <strong>{user.role || t("app.notAssigned")}</strong>
          </span>
        </AlertDescription>
      </Alert>
    );
  }

  if (error && !organization) {
    return (
      <Card>
        <CardContent className="pt-6">
          <p className="text-destructive">{error}</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {saveError && (
        <Alert variant="destructive">
          <AlertDescription>{saveError}</AlertDescription>
        </Alert>
      )}

      {saveSuccess && (
        <Alert>
          <CheckCircle className="h-4 w-4" />
          <AlertDescription>{saveSuccess}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5" />
            {t("app.generalInformation")}
          </CardTitle>
          <CardDescription>
            {t("app.viewAndEditYourOrganizationGeneralInformation")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div
            className="space-y-3 rounded-lg border border-gray-200 bg-gray-50/60 p-4"
            data-org-tour="storage-usage"
          >
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2 text-sm font-medium text-gray-900">
                <HardDrive className="h-4 w-4 shrink-0 text-gray-500" aria-hidden />
                {t("app.storageUsage")}
              </div>
              <div className="text-sm text-gray-600 sm:text-right tabular-nums">
                {storageLoading ? (
                  t("app.storageUsageLoading")
                ) : storageBytes !== null ? (
                  t("app.storageUsageSummary", {
                    used: formatUsedStorageBytes(storageBytes, i18n.language),
                    quota: String(ORG_STORAGE_QUOTA_GIB),
                  })
                ) : (
                  t("app.storageUsageUnavailable")
                )}
              </div>
            </div>
            {!storageLoading && storageBytes !== null ? (
              <Progress
                className="h-2.5 bg-gray-200/80"
                value={Math.min(
                  100,
                  (storageBytes / ORG_STORAGE_QUOTA_BYTES) * 100,
                )}
                aria-label={t("app.storageUsageProgressAria", {
                  used: formatUsedStorageBytes(storageBytes, i18n.language),
                  quota: String(ORG_STORAGE_QUOTA_GIB),
                })}
              />
            ) : null}
          </div>

          <div className="space-y-2">
            <label
              htmlFor="organization-id"
              className="text-sm font-medium text-gray-700"
            >
              {t("app.organizationId")}
            </label>
            <Input
              id="organization-id"
              value={organization?.id || ""}
              readOnly
              disabled
              className="bg-gray-50 cursor-not-allowed"
            />
          </div>

          <div className="space-y-2">
            <label
              htmlFor="organization-name"
              className="text-sm font-medium text-gray-700"
            >
              {t("app.organizationName")}{" "}
              <span className="text-destructive">*</span>
            </label>
            <Input
              id="organization-name"
              value={name}
              onChange={handleNameChange}
              onBlur={handleNameBlur}
              placeholder={t("app.enterOrganizationName")}
              className={`w-full ${
                nameError
                  ? "border-destructive focus-visible:ring-destructive"
                  : ""
              }`}
              aria-invalid={!!nameError}
              aria-describedby={nameError ? "name-error" : undefined}
            />
            {nameError && (
              <p id="name-error" className="text-sm text-destructive">
                {nameError}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <label
              htmlFor="organization-description"
              className="text-sm font-medium text-gray-700"
            >
              {t("app.description")}
            </label>
            <Textarea
              id="organization-description"
              value={description}
              onChange={handleDescriptionChange}
              placeholder={t("app.enterOrganizationDescription")}
              className="w-full min-h-[100px]"
            />
          </div>

          <div className="space-y-2">
            <label
              htmlFor="organization-email"
              className="text-sm font-medium text-gray-700"
            >
              {t("app.email")}
            </label>
            <Input
              id="organization-email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder={t("app.emailAddress")}
              className="w-full"
            />
          </div>

          <div className="space-y-2">
            <label
              htmlFor="organization-phone"
              className="text-sm font-medium text-gray-700"
            >
              {t("app.phone")}
            </label>
            <Input
              id="organization-phone"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder={t("app.enterPhone")}
              className="w-full"
            />
          </div>

          <div className="space-y-2">
            <label
              htmlFor="organization-logo"
              className="text-sm font-medium text-gray-700"
            >
              {t("app.organizationLogo")}
            </label>
            <div className="flex items-center gap-4">
              <div className="h-16 w-16 rounded-md flex items-center justify-center bg-gray-50 overflow-hidden text-center">
                {logo ? (
                  <img
                    src={logo}
                    alt={t("app.organizationLogo")}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="text-xs text-gray-400">
                    {t("app.noLogoUploaded")}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Input
                  id="organization-logo"
                  type="file"
                  accept="image/*"
                  onChange={handleLogoChange}
                  className="max-w-xs cursor-pointer"
                />
                {logo && (
                  <Button variant="outline" onClick={handleRemoveLogo}>
                    {t("app.removeLogo")}
                  </Button>
                )}
              </div>
            </div>
            {logoError && (
              <p className="text-sm text-destructive">{logoError}</p>
            )}
          </div>

          <div className="space-y-2">
            <label
              htmlFor="creation-date"
              className="text-sm font-medium text-gray-700"
            >
              {t("app.creationDate")}
            </label>
            <Input
              id="creation-date"
              value={formatDate(organization?.created_at ?? null)}
              readOnly
              disabled
              className="bg-gray-50 cursor-not-allowed"
            />
          </div>

          <div className="flex items-center justify-end">
            <Button
              onClick={handleSave}
              disabled={saving || !!nameError}
              className="bg-primary-600 text-white hover:bg-primary-700"
            >
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {saving ? t("app.saving") : t("app.saveChanges")}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
