"use client";

import React from "react";
import Link from "next/link";
import { Lock, Shield, FileCheck, BookOpen } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useTranslation } from "react-i18next";

const DOCS_URL = process.env.NEXT_PUBLIC_DOCS_URL;

export default function SecurityFooter() {
  const { t } = useTranslation();

  return (
    <div className="flex flex-wrap items-center justify-center gap-2 pt-4 text-xs text-muted-foreground">
      {DOCS_URL && (
        <Link
          href={DOCS_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 hover:text-primary-600 hover:underline"
        >
          <BookOpen className="h-3 w-3" />
          {t("app.documentation")}
        </Link>
      )}
      <Badge variant="outline" className="font-normal gap-1">
        <Lock className="h-3 w-3" />
        {t("app.securityBadgeAes256")}
      </Badge>
      <Badge variant="outline" className="font-normal gap-1">
        <Shield className="h-3 w-3" />
        {t("app.securityBadgeTls13")}
      </Badge>
      <Badge variant="outline" className="font-normal gap-1">
        <FileCheck className="h-3 w-3" />
        {t("app.securityBadgeRgpd")}
      </Badge>
    </div>
  );
}
