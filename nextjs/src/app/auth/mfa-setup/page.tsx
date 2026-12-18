"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslation } from "react-i18next";
import { createSPASassClient } from "@/lib/supabase/client";
import { MFASetup } from "@/components/MFASetup";
import { GlobalProvider } from "@/lib/context/GlobalContext";

function MFASetupContent() {
  const { t } = useTranslation();
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirect = searchParams.get("redirect");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const checkStatus = async () => {
    try {
      const supabase = await createSPASassClient();
      const client = supabase.getSupabaseClient();
      const {
        data: { user },
        error: userError,
      } = await client.auth.getUser();
      if (userError || !user) {
        router.push("/auth/login");
        return;
      }
      const { data: factorsData, error: factorsError } =
        await client.auth.mfa.listFactors();
      if (factorsError) {
        throw factorsError;
      }
      const totpFactors = factorsData?.totp || [];
      const hasVerified = totpFactors.some(
        (factor) => factor.status === "verified"
      );
      if (hasVerified) {
        const target =
          redirect && redirect.startsWith("/") ? redirect : "/app";
        router.push(target);
        return;
      }
      setLoading(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t("mfa.errors.failedToLoadStatus")
      );
      setLoading(false);
    }
  };

  useEffect(() => {
    checkStatus();
  }, []);

  const handleStatusChange = () => {
    checkStatus();
  };

  if (loading) {
    return (
      <div className="bg-white py-8 px-4 shadow sm:rounded-lg sm:px-10">
        <div className="text-sm text-gray-500">{t("mfa.loading")}</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white py-8 px-4 shadow sm:rounded-lg sm:px-10">
        <div className="mb-4 p-4 text-sm text-red-700 bg-red-100 rounded-lg">
          {error}
        </div>
      </div>
    );
  }

  return <MFASetup onStatusChange={handleStatusChange} />;
}

function MFAFallback() {
  const { t } = useTranslation();
  return (
    <div className="bg-white py-8 px-4 shadow sm:rounded-lg sm:px-10">
      <div className="text-sm text-gray-500">{t("mfa.loading")}</div>
    </div>
  );
}

export default function MFASetupPage() {
  return (
    <GlobalProvider>
      <Suspense fallback={<MFAFallback />}>
        <MFASetupContent />
      </Suspense>
    </GlobalProvider>
  );
}

