import React, { useState, useEffect } from "react";
import { createSPASassClient } from "@/lib/supabase/client";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Key, CheckCircle, XCircle, Loader2 } from "lucide-react";
import { Factor } from "@supabase/auth-js";
import { MFAEnrollTOTPParams } from "@supabase/auth-js";
import { useTranslation } from "react-i18next";
import { useGlobal } from "@/lib/context/GlobalContext";
import { Input } from "./ui/input";

interface MFASetupProps {
  onStatusChange?: () => void;
}

export function MFASetup({ onStatusChange }: MFASetupProps) {
  const { t } = useTranslation();
  const { organization } = useGlobal();
  const [factors, setFactors] = useState<Factor[]>([]);
  const [step, setStep] = useState<"list" | "name" | "enroll">("list");
  const [factorId, setFactorId] = useState("");
  const [qr, setQR] = useState("");
  const [verifyCode, setVerifyCode] = useState("");
  const [friendlyName, setFriendlyName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [actionInProgress, setActionInProgress] = useState(false);

  const fetchFactors = async () => {
    try {
      const supabase = await createSPASassClient();
      const { data, error } = await supabase
        .getSupabaseClient()
        .auth.mfa.listFactors();

      if (error) throw error;

      setFactors(data.all || []);
      setLoading(false);
    } catch (err) {
      console.error("Error fetching MFA factors:", err);
      setError(
        err instanceof Error ? err.message : "Failed to fetch MFA status"
      );
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFactors();
  }, []);

  const startEnrollment = async () => {
    if (!friendlyName.trim()) {
      setError(t("mfa.errors.nameRequired"));
      return;
    }

    setError("");
    setActionInProgress(true);

    try {
      const supabase = await createSPASassClient();
      const enrollParams: MFAEnrollTOTPParams = {
        factorType: "totp",
        friendlyName: friendlyName.trim(),
        issuer: organization?.name || undefined,
      };

      const { data, error } = await supabase
        .getSupabaseClient()
        .auth.mfa.enroll(enrollParams);

      if (error) throw error;

      setFactorId(data.id);
      setQR(data.totp.qr_code);
      setStep("enroll");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("mfa.errors.failedToStartEnrollment")
      );
      setStep("name");
    } finally {
      setActionInProgress(false);
    }
  };

  const verifyFactor = async () => {
    setError("");
    setActionInProgress(true);

    try {
      const supabase = await createSPASassClient();
      const client = supabase.getSupabaseClient();

      const challenge = await client.auth.mfa.challenge({ factorId });
      if (challenge.error) throw challenge.error;

      const verify = await client.auth.mfa.verify({
        factorId,
        challengeId: challenge.data.id,
        code: verifyCode,
      });
      if (verify.error) throw verify.error;

      await fetchFactors();
      resetEnrollment();
      onStatusChange?.();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t("mfa.errors.failedToVerifyCode")
      );
    } finally {
      setActionInProgress(false);
    }
  };

  const unenrollFactor = async (factorId: string) => {
    setError("");
    setActionInProgress(true);

    try {
      const supabase = await createSPASassClient();
      const { error } = await supabase
        .getSupabaseClient()
        .auth.mfa.unenroll({ factorId });

      if (error) throw error;

      await fetchFactors();
      onStatusChange?.();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("mfa.errors.failedToUnenrollFactor")
      );
    } finally {
      setActionInProgress(false);
    }
  };

  const resetEnrollment = () => {
    setStep("list");
    setFactorId("");
    setQR("");
    setVerifyCode("");
    setFriendlyName("");
    setError("");
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="flex justify-center items-center p-6">
          <Loader2 className="h-6 w-6 animate-spin" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Key className="h-5 w-5" />
          {t("mfa.title")}
        </CardTitle>
        <CardDescription>{t("mfa.infoDescription")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {factors.length > 0 && step === "list" && (
          <div className="space-y-4">
            {factors.map((factor) => (
              <div
                key={factor.id}
                className="flex items-center justify-between p-4 border rounded-lg"
              >
                <div className="flex items-center gap-3">
                  {factor.status === "verified" ? (
                    <CheckCircle className="h-5 w-5 text-green-500" />
                  ) : (
                    <XCircle className="h-5 w-5 text-red-500" />
                  )}
                  <div>
                    <p className="font-medium">
                      {factor.friendly_name || t("mfa.authenticatorApp")}
                    </p>
                    <p className="text-sm text-gray-500">
                      {t("mfa.added")}{" "}
                      {new Date(factor.created_at).toLocaleDateString()}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => unenrollFactor(factor.id)}
                  disabled={actionInProgress}
                  className="px-3 py-1 text-sm text-red-600 hover:text-red-700 disabled:opacity-50"
                >
                  {t("mfa.remove")}
                </button>
              </div>
            ))}
          </div>
        )}

        {step === "name" && (
          <div className="space-y-4">
            <div className="space-y-2">
              <label
                htmlFor="friendly-name"
                className="block text-sm font-medium text-gray-700"
              >
                {t("mfa.deviceName")}
              </label>
              <Input
                id="friendly-name"
                type="text"
                value={friendlyName}
                onChange={(e) => setFriendlyName(e.target.value)}
                placeholder={t("mfa.deviceNamePlaceholder")}
                autoFocus
              />
              <p className="text-sm text-gray-500">
                {t("mfa.nameDescription")}
              </p>
            </div>

            <div className="flex justify-end space-x-3">
              <button
                onClick={resetEnrollment}
                disabled={actionInProgress}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50"
              >
                {t("mfa.cancel")}
              </button>
              <button
                onClick={startEnrollment}
                disabled={actionInProgress || !friendlyName.trim()}
                className="flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 disabled:opacity-50"
              >
                {actionInProgress ? t("mfa.processing") : t("mfa.continue")}
              </button>
            </div>
          </div>
        )}

        {step === "enroll" && (
          <div className="space-y-4">
            <div className="flex justify-center">
              {qr && (
                <img
                  src={qr}
                  alt="QR Code"
                  className="w-48 h-48 border rounded-lg p-2"
                />
              )}
            </div>

            <div className="space-y-2">
              <label
                htmlFor="verify-code"
                className="block text-sm font-medium text-gray-700"
              >
                {t("mfa.verificationCode")}
              </label>
              <Input
                id="verify-code"
                type="text"
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value.trim())}
                placeholder={t("mfa.verificationCodePlaceholder")}
              />
            </div>

            <div className="flex justify-end space-x-3">
              <button
                onClick={resetEnrollment}
                disabled={actionInProgress}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50"
              >
                {t("mfa.cancel")}
              </button>
              <button
                onClick={verifyFactor}
                disabled={actionInProgress || verifyCode.length === 0}
                className="flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 disabled:opacity-50"
              >
                {actionInProgress ? t("mfa.verifying") : t("mfa.verify")}
              </button>
            </div>
          </div>
        )}

        {step === "list" && (
          <div className="space-y-4">
            <p className="text-sm text-gray-600">
              {factors.length === 0
                ? t("mfa.infoNoFactors")
                : t("mfa.infoWithFactors")}
            </p>
            <button
              onClick={() => setStep("name")}
              disabled={actionInProgress}
              className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 disabled:opacity-50"
            >
              {actionInProgress
                ? t("mfa.processing")
                : t("mfa.addNew")}
            </button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
