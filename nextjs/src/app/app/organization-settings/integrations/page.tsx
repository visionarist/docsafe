"use client";

import React from "react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useTranslation } from "react-i18next";

const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL;

export default function OrganizationIntegrationsPage() {
  const { t } = useTranslation();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("app.integrations")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col items-center justify-center text-center space-y-4 py-10">
        <p className="text-muted-foreground">
          {t("app.integrationsComingSoon")}
        </p>
        {CONTACT_EMAIL && (
          <Button asChild>
            <a href={`mailto:${CONTACT_EMAIL}`}>
              {t("app.integrationsAskForIntegration")}
            </a>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
