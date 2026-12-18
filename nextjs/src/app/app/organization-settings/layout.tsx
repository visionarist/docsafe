"use client";
import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  FileText,
  Settings,
  Users,
  FileStack,
  Plug,
  Shield,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { OrganizationSettingsTour } from "@/components/OrganizationSettingsTour";

export default function OrganizationSettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { t } = useTranslation();

  const organizationSettingsSections = [
    {
      id: "general",
      title: t("app.generalSettings"),
      href: "/app/organization-settings/general",
      icon: Settings,
    },
    {
      id: "security",
      title: t("app.security"),
      href: "/app/organization-settings/security",
      icon: Shield,
    },
    {
      id: "advisors",
      title: t("app.advisors"),
      href: "/app/organization-settings/advisors",
      icon: Users,
    },
    {
      id: "application-types",
      title: t("app.applicationTypes"),
      href: "/app/organization-settings/application-types",
      icon: FileText,
    },
    {
      id: "useful-documents",
      title: t("app.usefulDocuments"),
      href: "/app/organization-settings/useful-documents",
      icon: FileStack,
    },
    {
      id: "integrations",
      title: t("app.integrations"),
      href: "/app/organization-settings/integrations",
      icon: Plug,
    },
  ];

  return (
    <div className="space-y-6 p-6">
      <OrganizationSettingsTour />
      <div className="space-y-2" data-org-tour="welcome">
        <h1 className="text-3xl font-bold tracking-tight">
          {t("app.organizationSettings")}
        </h1>
        <p className="text-muted-foreground">
          {t("app.manageYourOrganizationSettingsAndMembers")}
        </p>
      </div>

      <div className="flex flex-col lg:flex-row gap-6">
        <div className="w-full lg:w-64 flex-shrink-0">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200">
            <nav className="p-4 space-y-1">
              {organizationSettingsSections.map((section) => {
                const isActive =
                  pathname === section.href ||
                  (section.id === "general" &&
                    pathname === "/app/organization-settings");
                return (
                  <Link
                    key={section.id}
                    href={section.href}
                    data-org-tour={`nav-${section.id}`}
                    className={`block p-3 rounded-md transition-colors ${
                      isActive
                        ? "bg-primary-50 text-primary-600 border border-primary-200"
                        : "text-gray-700 hover:bg-gray-50"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <section.icon
                        className={`w-5 h-5 ${
                          isActive ? "text-primary-600" : "text-gray-400"
                        }`}
                      />
                      <div>
                        <div
                          className={`text-sm font-medium ${
                            isActive ? "text-primary-900" : "text-gray-900"
                          }`}
                        >
                          {section.title}
                        </div>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>

        <div className="flex-1 min-w-0">{children}</div>
      </div>
    </div>
  );
}
