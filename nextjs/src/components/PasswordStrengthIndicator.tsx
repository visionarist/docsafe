"use client";

import React from "react";
import { Progress } from "@/components/ui/progress";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";

function getPasswordStrength(password: string): { score: number; label: string } {
  if (!password) return { score: 0, label: "weak" };
  let score = 0;
  if (password.length >= 6) score++;
  if (password.length >= 10) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^a-zA-Z0-9]/.test(password)) score++;
  if (score <= 1) return { score: 25, label: "weak" };
  if (score <= 2) return { score: 50, label: "fair" };
  if (score <= 4) return { score: 75, label: "good" };
  return { score: 100, label: "strong" };
}

export default function PasswordStrengthIndicator({ password }: { password: string }) {
  const { t } = useTranslation();
  const { score, label } = getPasswordStrength(password);

  if (!password) return null;

  const barColor =
    label === "weak"
      ? "[&>div]:bg-red-500"
      : label === "fair"
      ? "[&>div]:bg-amber-500"
      : label === "good"
      ? "[&>div]:bg-primary"
      : "[&>div]:bg-green-600";
  const textColor =
    label === "weak"
      ? "text-red-600"
      : label === "fair"
      ? "text-amber-600"
      : label === "good"
      ? "text-primary-600"
      : "text-green-600";

  return (
    <div className="mt-1 space-y-1">
      <Progress value={score} className={cn("h-1.5", barColor)} />
      <p className={cn("text-xs font-medium", textColor)}>
        {t(`auth.passwordStrength${label.charAt(0).toUpperCase() + label.slice(1)}`)}
      </p>
    </div>
  );
}
