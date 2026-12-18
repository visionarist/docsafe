"use client";

import { useTranslation } from "react-i18next";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { Building2 } from "lucide-react";
import { useGlobal } from "@/lib/context/GlobalContext";
import { getOrganizationSetting } from "@/lib/utils";

export function OrganizationSwitcher() {
  const { t } = useTranslation();
  const router = useRouter();
  const { organization, userOrganizations, switchOrganization } = useGlobal();
  const [isOpen, setIsOpen] = useState(false);

  if (userOrganizations.length <= 1) {
    return null;
  }

  const currentLogo = getOrganizationSetting(organization?.settings, "logo");

  const changeOrganization = async (organizationId: string) => {
    await switchOrganization(organizationId);
    setIsOpen(false);
    router.refresh();
  };

  const renderOrgIcon = (logo?: string, alt?: string) => {
    if (logo) {
      return (
        <img
          src={logo}
          alt={alt ?? ""}
          className="h-4 w-4 rounded object-cover"
        />
      );
    }
    return <Building2 className="h-4 w-4" />;
  };

  return (
    <div className="relative">
      <Button
        variant="outline"
        size="sm"
        className="gap-2"
        onClick={() => setIsOpen(!isOpen)}
      >
        {renderOrgIcon(currentLogo, organization?.name ?? undefined)}
        {organization?.name ?? t("app.organizationName")}
      </Button>
      {isOpen && (
        <div className="absolute right-0 mt-2 w-48 shadow-lg bg-white ring-1 ring-black ring-opacity-5 z-50">
          <div className="py-1" role="menu">
            {userOrganizations.map((org) => (
              <button
                key={org.id}
                onClick={() => void changeOrganization(org.id)}
                className={`flex items-center gap-2 w-full text-left px-4 py-2 text-sm hover:bg-gray-100 ${
                  organization?.id === org.id ? "bg-gray-100 font-medium" : ""
                }`}
                role="menuitem"
              >
                {renderOrgIcon(org.logo, org.name)}
                {org.name}
              </button>
            ))}
          </div>
        </div>
      )}
      {isOpen && (
        <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
      )}
    </div>
  );
}
