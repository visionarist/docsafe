"use client";

import { ArrowLeft } from "lucide-react";
import { useTranslation } from "react-i18next";

const WEBSITE_URL = process.env.NEXT_PUBLIC_WEBSITE_URL;

function hostOf(url: string) {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

export function AuthBackLink() {
  const { t } = useTranslation();

  if (!WEBSITE_URL) return null;

  return (
    <a
      href={WEBSITE_URL}
      className="absolute left-8 top-8 flex items-center text-sm text-gray-600 hover:text-gray-900 transition-colors"
    >
      <ArrowLeft className="w-4 h-4 mr-2" />
      {t("auth.backToWebsite", { siteUrl: hostOf(WEBSITE_URL) })}
    </a>
  );
}

export function AuthSidePanel() {
  const { t } = useTranslation();
  const productName = process.env.NEXT_PUBLIC_PRODUCTNAME || "DocSafe";

  return (
    <div className="hidden lg:flex lg:w-1/2 bg-gradient-to-br from-primary-600 to-primary-800">
      <div className="w-full flex items-center justify-center p-12">
        <div className="max-w-lg text-center">
          <h3 className="text-white text-3xl font-bold mb-4">{productName}</h3>
          <p className="text-primary-100 text-lg">
            {t("auth.sidePanelTagline", { productName })}
          </p>
        </div>
      </div>
    </div>
  );
}
