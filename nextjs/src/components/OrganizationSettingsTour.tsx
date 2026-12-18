"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { driver, DriveStep, type Driver } from "driver.js";
import "driver.js/dist/driver.css";
import { useTranslation } from "react-i18next";
import { useGlobal } from "@/lib/context/GlobalContext";
import { createSPASassClientAuthenticated as createSPASassClient } from "@/lib/supabase/client";

const NEW_APPLICATION_PATH = "/app/new-application";

export function OrganizationSettingsTour() {
  const router = useRouter();
  const { user, loading: globalLoading } = useGlobal();
  const { t, i18n } = useTranslation();
  const driverRef = useRef<Driver | null>(null);

  useEffect(() => {
    if (globalLoading || !user?.id) return;
    const profileId = user.id;

    let cancelled = false;
    let retryTimer: number | undefined;
    let tourStarted = false;

    async function startTour() {
      const supabase = await createSPASassClient();
      const { data, error } = await supabase.getProfile(profileId);
      if (cancelled || error || !data || data.start_guide === false) return;

      const finishTourWithPersist = async (
        tourDriver: Driver,
        options?: { redirectToNewApplication?: boolean }
      ) => {
        try {
          const sb = await createSPASassClient();
          const { error: saveError } = await sb.updateProfile(profileId, {
            start_guide: false,
          });
          if (saveError) {
            console.error("start_guide update failed:", saveError.message);
          }
        } finally {
          tourDriver.destroy();
          if (options?.redirectToNewApplication) {
            router.push(NEW_APPLICATION_PATH);
          }
        }
      };

      const progressText = i18n.language.startsWith("fr")
        ? "{{current}} sur {{total}}"
        : "{{current}} / {{total}}";

      const mountWhenReady = (attempt: number) => {
        if (cancelled || tourStarted) return;
        const elWelcome = document.querySelector('[data-org-tour="welcome"]');
        const elGeneral = document.querySelector('[data-org-tour="nav-general"]');
        const elAppTypes = document.querySelector(
          '[data-org-tour="nav-application-types"]'
        );
        const elAdvisors = document.querySelector(
          '[data-org-tour="nav-advisors"]'
        );
        const elDocs = document.querySelector(
          '[data-org-tour="nav-useful-documents"]'
        );
        const elNewApp = document.querySelector(
          '[data-tour="nav-new-application"]'
        );

        const missingBase =
          !elWelcome ||
          !elGeneral ||
          !elAppTypes ||
          !elAdvisors ||
          !elDocs ||
          !elNewApp;

        if (missingBase) {
          if (attempt < 30) {
            retryTimer = window.setTimeout(
              () => mountWhenReady(attempt + 1),
              100
            );
          }
          return;
        }

        tourStarted = true;

        const steps: DriveStep[] = [
          {
            element: '[data-org-tour="welcome"]',
            popover: {
              title: t("app.orgSettingsGuide.stepWelcomeTitle"),
              description: t("app.orgSettingsGuide.stepWelcomeDesc"),
              side: "bottom",
              align: "start",
            },
          },
          {
            element: '[data-org-tour="nav-general"]',
            popover: {
              title: t("app.orgSettingsGuide.stepGeneralTitle"),
              description: t("app.orgSettingsGuide.stepGeneralDesc"),
              side: "right",
              align: "start",
            },
          },
          {
            element: '[data-org-tour="nav-advisors"]',
            popover: {
              title: t("app.orgSettingsGuide.stepAdvisorsTitle"),
              description: t("app.orgSettingsGuide.stepAdvisorsDesc"),
              side: "right",
              align: "start",
            },
          },
          {
            element: '[data-org-tour="nav-application-types"]',
            popover: {
              title: t("app.orgSettingsGuide.stepApplicationTypesTitle"),
              description: t("app.orgSettingsGuide.stepApplicationTypesDesc"),
              side: "right",
              align: "start",
            },
          },
          {
            element: '[data-org-tour="nav-useful-documents"]',
            popover: {
              title: t("app.orgSettingsGuide.stepUsefulDocumentsTitle"),
              description: t("app.orgSettingsGuide.stepUsefulDocumentsDesc"),
              side: "right",
              align: "start",
            },
          },
          {
            element: '[data-tour="nav-new-application"]',
            popover: {
              title: t("app.orgSettingsGuide.stepNewApplicationTitle"),
              description: t("app.orgSettingsGuide.stepNewApplicationDesc"),
              side: "right",
              align: "start",
              onNextClick: (_el, _step, { driver: tourDriver }) => {
                void finishTourWithPersist(tourDriver, {
                  redirectToNewApplication: true,
                });
              },
            },
          },
        ];

        const d = driver({
          showProgress: true,
          progressText,
          smoothScroll: true,
          popoverClass: "org-settings-tour-popover",
          steps,
          onPopoverRender: (popover, { driver: tour }) => {
            if (popover.wrapper.querySelector("[data-org-tour-permanent-btn]"))
              return;
            const btn = document.createElement("button");
            btn.type = "button";
            btn.setAttribute("data-org-tour-permanent-btn", "1");
            btn.textContent = t("app.orgSettingsGuide.closePermanently");
            btn.className =
              "text-xs font-medium text-primary-600 hover:text-primary-800 underline underline-offset-2 mr-auto py-1";
            btn.addEventListener("click", (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              void finishTourWithPersist(tour);
            });
            popover.footerButtons.insertBefore(
              btn,
              popover.footerButtons.firstChild
            );
          },
        });

        driverRef.current = d;
        d.drive();
      };

      mountWhenReady(0);
    }

    const tmr = window.setTimeout(() => void startTour(), 200);

    return () => {
      cancelled = true;
      window.clearTimeout(tmr);
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
      driverRef.current?.destroy();
      driverRef.current = null;
    };
  }, [globalLoading, user?.id, router, t, i18n.language]);

  return null;
}
