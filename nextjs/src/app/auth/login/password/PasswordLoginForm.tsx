"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import { createSPASassClient } from "@/lib/supabase/client";
import SSOButtons from "@/components/SSOButtons";

export function PasswordLoginForm({
  signupEnabled = true,
}: {
  signupEnabled?: boolean;
}) {
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showMFAPrompt, setShowMFAPrompt] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirect = searchParams.get("redirect");

  useEffect(() => {
    const emailParam = searchParams.get("email");
    if (emailParam) setEmail(emailParam);
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const client = await createSPASassClient();
      const { error: signInError } = await client.loginEmail(email, password);

      if (signInError) throw signInError;

      const supabase = client.getSupabaseClient();
      const { data: userData } = await supabase.auth.getUser();
      let requireMFA = false;
      if (userData.user) {
        requireMFA = await client.organizationRequiresMFAForUser(
          userData.user.id
        );
      }
      if (requireMFA) {
        const { data: factorsData } = await supabase.auth.mfa.listFactors();
        const totpFactors = factorsData?.totp || [];
        if (totpFactors.length === 0) {
          const target =
            redirect && redirect.startsWith("/") ? redirect : "/app";
          router.push(
            `/auth/mfa-setup${target ? `?redirect=${encodeURIComponent(target)}` : ""}`
          );
          return;
        }
      }
      const { data: mfaData, error: mfaError } =
        await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (mfaError) throw mfaError;
      if (
        mfaData.nextLevel === "aal2" &&
        mfaData.nextLevel !== mfaData.currentLevel
      ) {
        setShowMFAPrompt(true);
      } else {
        const target =
          redirect && redirect.startsWith("/") ? redirect : "/app";
        router.push(target);
        return;
      }
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError(t("auth.unknownError"));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (showMFAPrompt) {
      if (redirect && redirect.startsWith("/")) {
        router.push(`/auth/2fa?redirect=${encodeURIComponent(redirect)}`);
      } else {
        router.push("/auth/2fa");
      }
    }
  }, [showMFAPrompt, router, redirect]);

  const loginHref = `/auth/login${redirect ? `?redirect=${encodeURIComponent(redirect)}` : ""}`;

  return (
    <div className="bg-white py-8 px-4 shadow sm:rounded-lg sm:px-10">
      {error && (
        <div className="mb-4 p-4 text-sm text-red-700 bg-red-100 rounded-lg">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div>
          <label
            htmlFor="email"
            className="block text-sm font-medium text-gray-700"
          >
            {t("auth.email")}
          </label>
          <div className="mt-1">
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="block w-full appearance-none rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-primary-500"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="password"
            className="block text-sm font-medium text-gray-700"
          >
            {t("auth.password")}
          </label>
          <div className="mt-1">
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="block w-full appearance-none rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-primary-500"
            />
          </div>
        </div>

        <div className="flex items-center justify-between">
          <div className="text-sm">
            <Link
              href="/auth/forgot-password"
              className="font-medium text-primary-600 hover:text-primary-500"
            >
              {t("auth.forgotPassword")}
            </Link>
          </div>
        </div>

        <div>
          <button
            type="submit"
            disabled={loading}
            className="flex w-full justify-center rounded-md border border-transparent bg-primary-600 py-2 px-4 text-sm font-medium text-white shadow-sm hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 disabled:opacity-50"
          >
            {loading ? t("auth.signingIn") : t("auth.signIn")}
          </button>
        </div>

        <div className="relative">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-gray-300" />
          </div>
          <div className="relative flex justify-center text-sm">
            <span className="bg-white px-2 text-gray-500">{t("auth.or")}</span>
          </div>
        </div>

        <div className="text-center text-sm">
          <Link
            href={loginHref}
            className="font-medium text-primary-600 hover:text-primary-500"
          >
            {t("auth.receiveConnectionLink")}
          </Link>
        </div>
      </form>

      <SSOButtons onError={setError} />

      {signupEnabled && (
        <p className="mt-6 text-center text-sm text-gray-600">
          {t("auth.dontHaveAccount")}{" "}
          <Link
            href="/app/onboarding"
            className="font-medium text-primary-600 hover:text-primary-500"
          >
            {t("auth.signUp")}
          </Link>
        </p>
      )}
    </div>
  );
}
