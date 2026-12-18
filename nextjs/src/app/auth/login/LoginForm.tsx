"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import { createSPASassClient } from "@/lib/supabase/client";
import SSOButtons from "@/components/SSOButtons";
import { CheckCircle } from "lucide-react";

export function LoginForm({ signupEnabled = true }: { signupEnabled?: boolean }) {
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [magicLinkSent, setMagicLinkSent] = useState(false);
  const searchParams = useSearchParams();
  const redirect = searchParams.get("redirect");

  const handleMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    setMagicLinkSent(false);

    try {
      const checkRes = await fetch("/api/auth/magic-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const checkData = await checkRes.json();

      if (!checkRes.ok || !checkData.exists) {
        throw new Error(
          checkData.error || t("auth.noAccountFound")
        );
      }

      const client = await createSPASassClient();
      const siteUrl =
        process.env.NEXT_PUBLIC_SITE_URL || window.location.origin;
      const { error: magicLinkError } = await client.signInWithMagicLink(
        email.trim(),
        `${siteUrl}/api/auth/callback?magic_link=1`
      );

      if (magicLinkError) throw magicLinkError;

      setMagicLinkSent(true);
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

  if (magicLinkSent) {
    return (
      <div className="bg-white py-8 px-4 shadow sm:rounded-lg sm:px-10">
        <div className="text-center">
          <div className="flex justify-center mb-4">
            <CheckCircle className="h-16 w-16 text-green-500" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">
            {t("auth.magicLinkSentTitle")}
          </h2>
          <p className="text-gray-600 mb-8">
            {t("auth.magicLinkSentDescription", { email })}
          </p>
          <div className="mt-6 text-center text-sm space-y-2">
            <Link
              href="/auth/login"
              className="font-medium text-primary-600 hover:text-primary-500 block"
            >
              {t("auth.backToLogin")}
            </Link>
            <Link
              href={(() => {
                const p = new URLSearchParams();
                p.set("email", email);
                if (redirect) p.set("redirect", redirect);
                return `/auth/login/password?${p.toString()}`;
              })()}
              className="font-medium text-primary-600 hover:text-primary-500 block"
            >
              {t("auth.loginWithPassword")}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white py-8 px-4 shadow sm:rounded-lg sm:px-10">
      {error && (
        <div className="mb-4 p-4 text-sm text-red-700 bg-red-100 rounded-lg">
          {error}
        </div>
      )}

      <form onSubmit={handleMagicLink} className="space-y-6">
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
          <button
            type="submit"
            disabled={loading || !email}
            className="flex w-full justify-center rounded-md border border-transparent bg-primary-600 py-2 px-4 text-sm font-medium text-white shadow-sm hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 disabled:opacity-50"
          >
            {loading ? t("auth.sending") : t("auth.signIn")}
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
            href={(() => {
              const p = new URLSearchParams();
              if (email) p.set("email", email);
              if (redirect) p.set("redirect", redirect);
              return `/auth/login/password${p.toString() ? `?${p.toString()}` : ""}`;
            })()}
            className="font-medium text-primary-600 hover:text-primary-500"
          >
            {t("auth.loginWithPassword")}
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
