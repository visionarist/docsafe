import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import en from "../locales/en.json";
import fr from "../locales/fr.json";

const getInitialLanguage = (): string => {
  if (typeof window !== "undefined") {
    const savedLanguage = localStorage.getItem("lang");
    if (savedLanguage) {
      return savedLanguage;
    }
    return "fr";
  }
  return "fr";
};

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    fr: { translation: fr },
  },
  lng: getInitialLanguage(),
  fallbackLng: "fr",
  interpolation: {
    escapeValue: false,
  },
  react: {
    useSuspense: false,
  },
});

if (typeof window !== "undefined") {
  i18n.on("languageChanged", (lng) => {
    localStorage.setItem("lang", lng);
  });
}

export default i18n;
