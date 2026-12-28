import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './locales/en';
import es from './locales/es';
import ptPT from './locales/pt-PT';
import type { LanguageCode } from './languages';

export const resources = {
  'pt-PT': { translation: ptPT },
  es: { translation: es },
  en: { translation: en },
} as const;

let initialized = false;

/** Inicializa o i18next uma única vez. O idioma real é aplicado pelo SettingsProvider. */
export function initI18n(language: LanguageCode) {
  if (!initialized) {
    initialized = true;
    void i18n.use(initReactI18next).init({
      resources,
      lng: language,
      fallbackLng: 'en',
      interpolation: { escapeValue: false },
      returnNull: false,
    });
  } else if (i18n.language !== language) {
    void i18n.changeLanguage(language);
  }
  return i18n;
}

export default i18n;
