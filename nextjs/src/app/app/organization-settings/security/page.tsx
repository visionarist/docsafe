"use client";

import React, { useState, useEffect } from "react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useGlobal, ROLES } from "@/lib/context/GlobalContext";
import { createSPASassClientAuthenticated as createSPASassClient } from "@/lib/supabase/client";
import { Shield, CheckCircle, AlertCircle, Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { getOrganizationSetting } from "@/lib/utils";

type MfaScope = "collaborators" | "clients" | "both" | "none";

export default function OrganizationSecurityPage() {
  const {
    user,
    loading: globalLoading,
    organization: globalOrganization,
    refreshOrganization,
  } = useGlobal();
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>("");
  const [mfaScope, setMfaScope] = useState<MfaScope>("none");
  const [saving, setSaving] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string>("");
  const [saveSuccess, setSaveSuccess] = useState<string>("");

  useEffect(() => {
    const orgId = user?.organization_id;
    if (!orgId) return;

    const load = async () => {
      try {
        setLoading(true);
        const supabase = await createSPASassClient();
        const { data, error: orgError } = await supabase.getOrganization(orgId);
        if (orgError) throw orgError;
        if (data) {
          const scope = getOrganizationSetting(data.settings, "mfaScope") as MfaScope | undefined;
          const legacy = getOrganizationSetting(data.settings, "requireMFA");
          if (scope && ["collaborators", "clients", "both", "none"].includes(scope)) {
            setMfaScope(scope);
          } else if (legacy === "true") {
            setMfaScope("both");
          } else {
            setMfaScope("none");
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load");
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [user?.organization_id]);

  useEffect(() => {
    if (globalOrganization) {
      const scope = getOrganizationSetting(globalOrganization.settings, "mfaScope") as MfaScope | undefined;
      const legacy = getOrganizationSetting(globalOrganization.settings, "requireMFA");
      if (scope && ["collaborators", "clients", "both", "none"].includes(scope)) {
        setMfaScope(scope);
      } else if (legacy === "true") {
        setMfaScope("both");
      } else {
        setMfaScope("none");
      }
    }
  }, [globalOrganization]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.organization_id) return;

    const canSave = user?.role === ROLES.ADMIN || user?.role === ROLES.ADVISOR;
    if (!canSave) return;

    setSaving(true);
    setSaveError("");
    setSaveSuccess("");

    try {
      const supabase = await createSPASassClient();
      const { data: org } = await supabase.getOrganization(user.organization_id);
      if (!org) throw new Error("Organization not found");

      const settings = (org.settings && typeof org.settings === "object"
        ? { ...(org.settings as Record<string, unknown>) }
        : {}) as Record<string, unknown>;

      settings.mfaScope = mfaScope;
      settings.requireMFA = mfaScope === "none" ? null : "true";

      const { data, error: updateError } = await supabase.updateOrganization(
        user.organization_id,
        { settings } as Parameters<typeof supabase.updateOrganization>[1],
      );

      if (updateError) throw updateError;
      if (!data) throw new Error("Update failed");

      setSaveSuccess(t("app.organizationInformationUpdatedSuccessfully"));
      await refreshOrganization();
      setTimeout(() => setSaveSuccess(""), 5000);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const canAccess = user?.role === ROLES.ADMIN || user?.role === ROLES.ADVISOR;

  if (globalLoading || loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
      </div>
    );
  }

  if (!canAccess) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" />
        <AlertDescription>{t("app.accessDenied")}</AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="space-y-6">
      {(error || saveError) && (
        <Alert variant="destructive">
          <AlertDescription>{error || saveError}</AlertDescription>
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
            <Shield className="h-5 w-5" />
            {t("app.security")}
          </CardTitle>
          <CardDescription>
            {t("app.mfaSecurityDescription")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-4">
            <label className="text-sm font-medium text-gray-700 block">
              {t("app.mfaRequirement")}
            </label>
            <div className="space-y-3">
              {([
                { value: "none" as const, label: t("app.mfaScopeNone") },
                { value: "collaborators" as const, label: t("app.mfaScopeCollaborators") },
                { value: "clients" as const, label: t("app.mfaScopeClients") },
                { value: "both" as const, label: t("app.mfaScopeBoth") },
              ]).map((opt) => (
                <label
                  key={opt.value}
                  className="flex items-center gap-3 p-3 rounded-lg border cursor-pointer hover:bg-muted/50"
                >
                  <input
                    type="radio"
                    name="mfaScope"
                    value={opt.value}
                    checked={mfaScope === opt.value}
                    onChange={() => setMfaScope(opt.value)}
                    className="text-primary-600"
                  />
                  <span className="text-sm">{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <Button
              onClick={handleSave}
              disabled={saving}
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
