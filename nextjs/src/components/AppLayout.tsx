"use client";
import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Menu,
  X,
  ChevronDown,
  LogOut,
  Key,
  List,
  FilePlus,
  Building2,
  Users,
  User,
  Mail,
} from "lucide-react";
import { useGlobal, UserRole, ROLES, SELECTED_ORG_KEY } from "@/lib/context/GlobalContext";
import { createSPASassClient } from "@/lib/supabase/client";
import { createSPASassClientAuthenticated } from "@/lib/supabase/client";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { OrganizationSwitcher } from "@/components/OrganizationSwitcher";
import { useTranslation } from "react-i18next";
import i18n from "@/lib/i18n";
import { getOrganizationSetting } from "@/lib/utils";
import SecurityFooter from "@/components/SecurityFooter";
import NotificationBell from "@/components/NotificationBell";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const [isSidebarOpen, setSidebarOpen] = useState(false);
  const [isUserDropdownOpen, setUserDropdownOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useTranslation();

  const { user, organization } = useGlobal();
  const isOnboarding = pathname === "/app/onboarding";
  const [applicationOwner, setApplicationOwner] = useState<{
    fistname: string | null;
    lastname: string | null;
    email: string | null;
  } | null>(null);

  const handleLogout = async () => {
    try {
      i18n.changeLanguage("fr");
      localStorage.removeItem("lang");
      localStorage.removeItem(SELECTED_ORG_KEY);

      const client = await createSPASassClient();
      await client.logout();
    } catch (error) {
      console.error("Error logging out:", error);
    }
  };

  const handleUserSettings = async () => {
    router.push("/app/user-settings");
  };

  const getInitials = (email: string) => {
    const parts = email.split("@")[0].split(/[._-]/);
    return parts.length > 1
      ? (parts[0][0] + parts[1][0]).toUpperCase()
      : parts[0].slice(0, 2).toUpperCase();
  };

  const productName = process.env.NEXT_PUBLIC_PRODUCTNAME;
  const brandingLogo = getOrganizationSetting(organization?.settings, "logo");
  const brandingName = organization?.name || productName;

  const navigation: Array<{
    name: string;
    href: string;
    icon: React.ComponentType<{ className?: string }>;
    roles?: UserRole[];
  }> = [
    { name: t("app.applicationList"), href: "/app", icon: List, roles: [] },
    {
      name: t("app.newApplication"),
      href: "/app/new-application",
      icon: FilePlus,
      roles: [ROLES.ADVISOR, ROLES.ADMIN],
    },
    {
      name: t("app.contacts"),
      href: "/app/contacts",
      icon: Users,
      roles: [ROLES.ADVISOR, ROLES.ADMIN],
    },
    {
      name: t("app.organizationSettings"),
      href: "/app/organization-settings",
      icon: Building2,
      roles: [ROLES.ADVISOR, ROLES.ADMIN],
    },
  ];

  const filterNavigationItems = (
    items: typeof navigation,
    userRole: UserRole | undefined
  ): typeof navigation => {
    if (!userRole) {
      return items.filter((item) => !item.roles || item.roles.length === 0);
    }

    return items.filter(
      (item) =>
        !item.roles || item.roles.length === 0 || item.roles.includes(userRole)
    );
  };

  const filteredNavigation = filterNavigationItems(navigation, user?.role);

  const toggleSidebar = () => setSidebarOpen(!isSidebarOpen);

  useEffect(() => {
    const match = pathname.match(/^\/app\/applications\/([a-f0-9-]+)$/i);
    const appId = match?.[1];

    if (user?.role === ROLES.CUSTOMER && appId) {
      createSPASassClientAuthenticated()
        .then((supabase) => supabase.getApplicationWithOwner(appId))
          .then(({ data, error }) => {
            if (error || !data?.owner) {
              setApplicationOwner(null);
              return;
            }
            setApplicationOwner(data.owner);
          })
        .catch(() => setApplicationOwner(null));
    } else {
      setApplicationOwner(null);
    }
  }, [user?.role, pathname]);

  return (
    <div className="min-h-screen bg-gray-100">
      {!isOnboarding && isSidebarOpen && (
        <div
          className="fixed inset-0 bg-gray-600 bg-opacity-75 z-20 lg:hidden"
          onClick={toggleSidebar}
        />
      )}

      {!isOnboarding && (
        <div
          className={`fixed inset-y-0 left-0 w-64 bg-white shadow-lg transform transition-transform duration-200 ease-in-out z-30 flex flex-col ${
            isSidebarOpen ? "translate-x-0" : "-translate-x-full"
          } lg:translate-x-0`}
        >
        <div className="h-16 flex items-center justify-between px-4 border-b flex-shrink-0">
          <span className="flex items-center text-xl font-semibold text-gray-900">
            {brandingLogo ? (
              <img
                src={brandingLogo}
                alt={brandingName || t("app.organizationSettings")}
                className="h-9 w-9 rounded-md object-cover mr-2"
              />
            ) : (
              <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary-600 mr-2">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="#0887c2"
                  stroke="white"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-5 w-5"
                >
                  <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
                </svg>
              </div>
            )}

            {brandingName}
          </span>
          <button
            onClick={toggleSidebar}
            className="lg:hidden text-gray-500 hover:text-gray-700"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="mt-4 px-2 space-y-1 flex-shrink-0">
          {filteredNavigation.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.name}
                href={item.href}
                data-tour="nav-new-application"
                className={`group flex items-center px-2 py-2 text-sm font-medium rounded-md ${
                  isActive
                    ? "bg-primary-50 text-primary-600"
                    : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                }`}
              >
                <item.icon
                  className={`mr-3 h-5 w-5 ${
                    isActive
                      ? "text-primary-500"
                      : "text-gray-400 group-hover:text-gray-500"
                  }`}
                />
                {item.name}
              </Link>
            );
          })}
        </nav>

        {/* Organization Contact Details - for customers only */}
        {user?.role === ROLES.CUSTOMER && organization && (
          <div className="mt-auto pb-16 px-4 py-4 border-t border-gray-200 flex-shrink-0">
            <div className="space-y-2">
              <div>
                <p className="text-sm font-medium text-gray-900">
                  {organization.name}
                </p>
                {organization.description && (
                  <p className="text-xs text-gray-600 mt-1 line-clamp-2">
                    {organization.description}
                  </p>
                )}
              </div>
              {applicationOwner && (
                <div>
                  <p className="text-xs text-gray-500">
                    {t("app.yourContactAt", { company: organization.name })}:{" "}
                    <br />
                    <span className="inline-flex items-center gap-1.5">
                      <User className="h-4 w-4 flex-shrink-0 text-gray-400" />
                      {[applicationOwner.fistname, applicationOwner.lastname]
                        .filter(Boolean)
                        .join(" ") || null}
                    </span>
                    <br />
                    <span className="inline-flex items-center gap-1.5">
                      <Mail className="h-4 w-4 flex-shrink-0 text-gray-400" />
                      {applicationOwner.email ? (
                        <a
                          href={`mailto:${applicationOwner.email}`}
                          className="text-primary-600 hover:text-primary-700 hover:underline"
                        >
                          {applicationOwner.email}
                        </a>
                      ) : null}
                    </span>
                  </p>
                </div>
              )}
              {getOrganizationSetting(organization.settings, "contactEmail") && (
                <div>
                  <p className="text-xs text-gray-500">
                    {t("app.email")}:{" "}
                    <a
                      href={`mailto:${getOrganizationSetting(organization.settings, "contactEmail")}`}
                      className="text-primary-600 hover:text-primary-700 hover:underline"
                    >
                      {getOrganizationSetting(organization.settings, "contactEmail")}
                    </a>
                  </p>
                </div>
              )}
              {getOrganizationSetting(organization.settings, "contactPhone") && (
                <div>
                  <p className="text-xs text-gray-500">
                    {t("app.phone")}:{" "}
                    <a
                      href={`tel:${getOrganizationSetting(organization.settings, "contactPhone")}`}
                      className="text-primary-600 hover:text-primary-700 hover:underline"
                    >
                      {getOrganizationSetting(organization.settings, "contactPhone")}
                    </a>
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
        </div>
      )}

      <div className={isOnboarding ? "" : "lg:pl-64"}>
        <div className="sticky top-0 z-10 flex items-center justify-between h-16 bg-white shadow-sm px-4">
          <div className="flex items-center gap-3">
            {isOnboarding ? (
              <span className="flex items-center text-xl font-semibold text-gray-900">
                {brandingLogo ? (
                  <img
                    src={brandingLogo}
                    alt={brandingName || t("app.organizationSettings")}
                    className="h-9 w-9 rounded-md object-cover mr-2"
                  />
                ) : (
                  <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary-600 mr-2">
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 24 24"
                      fill="#0887c2"
                      stroke="white"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="h-5 w-5"
                    >
                      <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
                    </svg>
                  </div>
                )}
                {brandingName}
              </span>
            ) : (
              <button
                onClick={toggleSidebar}
                className="lg:hidden text-gray-500 hover:text-gray-700"
              >
                <Menu className="h-6 w-6" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-4 ml-auto">
            <OrganizationSwitcher />
            {!isOnboarding && <NotificationBell />}
            <LanguageSwitcher />
            {!isOnboarding && (
              <div className="relative">
                <button
                  onClick={() => setUserDropdownOpen(!isUserDropdownOpen)}
                  className="flex items-center space-x-2 text-sm text-gray-700 hover:text-gray-900"
                >
                  <div className="w-8 h-8 rounded-full bg-primary-100 flex items-center justify-center">
                    <span className="text-primary-700 font-medium">
                      {user ? getInitials(user.email) : "??"}
                    </span>
                  </div>
                  <span>{user?.email || t("auth.loading")}</span>
                  <ChevronDown className="h-4 w-4" />
                </button>

                {isUserDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-64 bg-white rounded-md shadow-lg border">
                    <div className="p-2 border-b border-gray-100">
                      <p className="text-xs text-gray-500">
                        {t("auth.loggedInAs")}
                      </p>
                      <p className="text-sm font-medium text-gray-900 truncate">
                        {user?.email}
                      </p>
                    </div>
                    <div className="py-1">
                      <button
                        onClick={() => {
                          setUserDropdownOpen(false);
                          handleUserSettings();
                        }}
                        className="w-full flex items-center px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                      >
                        <Key className="mr-3 h-4 w-4 text-gray-400" />
                        {t("app.userSettings")}
                      </button>
                      <button
                        onClick={() => {
                          handleLogout();
                          setUserDropdownOpen(false);
                        }}
                        className="w-full flex items-center px-4 py-2 text-sm text-red-600 hover:bg-red-50"
                      >
                        <LogOut className="mr-3 h-4 w-4 text-red-400" />
                        {t("auth.logout")}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <main className={isOnboarding ? "p-0" : "p-4 flex flex-col min-h-[calc(100vh-4rem)]"}>
          <div className="flex-1">{children}</div>
          {!isOnboarding && (
            <SecurityFooter />
          )}
        </main>
      </div>
    </div>
  );
}
