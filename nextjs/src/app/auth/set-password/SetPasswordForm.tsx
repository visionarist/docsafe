"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createSPASassClient } from "@/lib/supabase/client";
import Link from "next/link";
import PasswordStrengthIndicator from "@/components/PasswordStrengthIndicator";

export function SetPasswordForm() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const applicationId = searchParams.get("applicationId");
  const redirect = searchParams.get("redirect");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (password !== confirmPassword) {
      setError("Passwords don't match");
      return;
    }

    if (password.length < 6) {
      setError("Password must be at least 6 characters");
      return;
    }

    setLoading(true);

    try {
      let emailToLogin: string | null = null;
      let redirectTo: string | null = null;

      if (token) {
        const setPasswordResponse = await fetch("/api/auth/set-password", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            token,
            password,
            applicationId,
          }),
        });

        const setPasswordData = await setPasswordResponse.json();

        if (!setPasswordResponse.ok || !setPasswordData.success) {
          throw new Error(setPasswordData.error || "Failed to set password");
        }

        emailToLogin = setPasswordData.email as string;
        redirectTo = setPasswordData.redirectTo as string;
      }

      const supabase = await createSPASassClient();
      const client = supabase.getSupabaseClient();

      if (emailToLogin) {
        const { error: loginError } = await supabase.loginEmail(
          emailToLogin,
          password
        );

        if (loginError) {
          throw loginError;
        }
      } else {
        const { error: updateError } = await client.auth.updateUser({
          password,
        });

        if (updateError) {
          throw updateError;
        }
      }
      const { data: userData } = await client.auth.getUser();
      let requireMFA = false;
      if (userData.user) {
        requireMFA = await supabase.organizationRequiresMFAForUser(
          userData.user.id
        );
      }
      if (requireMFA) {
        const { data: factorsData } = await client.auth.mfa.listFactors();
        const totpFactors = factorsData?.totp || [];
        if (totpFactors.length === 0) {
          const target =
            redirectTo && redirectTo.startsWith("/")
              ? redirectTo
              : redirect && redirect.startsWith("/")
              ? redirect
              : "/app";
          router.push(
            `/auth/mfa-setup${target ? `?redirect=${encodeURIComponent(target)}` : ""}`
          );
          return;
        }
      }
      if (redirectTo) {
        router.push(redirectTo);
        return;
      }
      if (redirect && redirect.startsWith("/")) {
        router.push(redirect);
      } else {
        router.push("/app");
      }
    } catch (err: Error | unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("Failed to update password");
      }
    } finally {
      setLoading(false);
    }
  };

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
            htmlFor="password"
            className="block text-sm font-medium text-gray-700"
          >
            Nouveau mot de passe
          </label>
          <div className="mt-1">
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="new-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="block w-full appearance-none rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-primary-500"
            />
            <PasswordStrengthIndicator password={password} />
          </div>
        </div>

        <div>
          <label
            htmlFor="confirmPassword"
            className="block text-sm font-medium text-gray-700"
          >
            Confirmer votre mot de passe
          </label>
          <div className="mt-1">
            <input
              id="confirmPassword"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="block w-full appearance-none rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-primary-500"
            />
          </div>
        </div>

        <div>
          <button
            type="submit"
            disabled={loading}
            className="flex w-full justify-center rounded-md border border-transparent bg-primary-600 py-2 px-4 text-sm font-medium text-white shadow-sm hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 disabled:opacity-50"
          >
            {loading
              ? "Mise à jour du mot de passe..."
              : "Définir le mot de passe"}
          </button>
        </div>
      </form>

      <div className="mt-6 text-center text-sm">
        <Link
          href="/auth/login"
          className="font-medium text-primary-600 hover:text-primary-500"
        >
          Retour à la connexion
        </Link>
      </div>
    </div>
  );
}


