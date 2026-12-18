"use client";

import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import Image from "next/image";

export function LanguageSwitcher() {
  const { i18n, t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);

  const languages = [
    {
      code: "en",
      label: t("settings.languages.english"),
      flag: "/flags/gb.svg",
    },
    {
      code: "fr",
      label: t("settings.languages.french"),
      flag: "/flags/fr.svg",
    },
  ];

  const currentLanguage =
    languages.find((lang) => lang.code === i18n.language) || languages[0];

  const changeLanguage = (langCode: string) => {
    i18n.changeLanguage(langCode);
    setIsOpen(false);
  };

  return (
    <div className="relative">
      <Button
        variant="outline"
        size="sm"
        className="gap-2"
        onClick={() => setIsOpen(!isOpen)}
      >
        <Image
          src={currentLanguage.flag}
          alt={currentLanguage.label}
          width={16}
          height={12}
          className="h-3 w-4 object-cover"
        />
        {currentLanguage.label}
      </Button>
      {isOpen && (
        <div className="absolute right-0 mt-2 w-48 shadow-lg bg-white ring-1 ring-black ring-opacity-5 z-50">
          <div className="py-1" role="menu">
            {languages.map((lang) => (
              <button
                key={lang.code}
                onClick={() => changeLanguage(lang.code)}
                className={`flex items-center gap-2 w-full text-left px-4 py-2 text-sm hover:bg-gray-100 ${
                  i18n.language === lang.code ? "bg-gray-100 font-medium" : ""
                }`}
                role="menuitem"
              >
                <Image
                  src={lang.flag}
                  alt={lang.label}
                  width={20}
                  height={15}
                  className="h-3.5 w-5 object-cover"
                />
                {lang.label}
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
