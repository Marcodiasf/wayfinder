import { getLocales } from 'expo-localization';
import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';

import { createSettingsRepo, DEFAULT_AUTO_VISIT_RADIUS_M } from '@/db/repositories/settings';
import type { UserSettings } from '@/domain/types';
import type { UnitSystem } from '@/domain/units';
import { initI18n } from '@/i18n';
import { languageFromDevice, type LanguageCode } from '@/i18n/languages';

interface SettingsContextValue {
  settings: UserSettings;
  /** Locale BCP-47 para formatação de números e datas (igual ao idioma escolhido). */
  locale: string;
  setLanguage(language: LanguageCode): void;
  setUnits(units: UnitSystem): void;
  setAutoVisitRadius(meters: number): void;
  setAutoVisitEnabled(enabled: boolean): void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

function deviceDefaults(): UserSettings {
  const [locale] = getLocales();
  return {
    language: languageFromDevice(locale?.languageCode),
    units: locale?.measurementSystem === 'us' ? 'imperial' : 'metric',
    autoVisitRadiusM: DEFAULT_AUTO_VISIT_RADIUS_M,
    autoVisitEnabled: true,
  };
}

/**
 * Carrega as definições da base local, inicializa o i18n e expõe-nas a toda a app.
 * Mudar idioma ou unidades só afeta a apresentação: os dados guardados não mudam.
 */
export function SettingsProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const repo = useMemo(() => createSettingsRepo(db), [db]);
  const [settings, setSettings] = useState<UserSettings | null>(null);

  useEffect(() => {
    let cancelled = false;
    repo.load(deviceDefaults()).then((loaded) => {
      if (cancelled) return;
      initI18n(loaded.language);
      setSettings(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [repo]);

  const update = useCallback(
    <K extends keyof UserSettings>(key: K, value: UserSettings[K]) => {
      setSettings((prev) => (prev ? { ...prev, [key]: value } : prev));
      if (key === 'language') initI18n(value as LanguageCode);
      void repo.save(key, value);
    },
    [repo],
  );

  const value = useMemo<SettingsContextValue | null>(
    () =>
      settings && {
        settings,
        locale: settings.language,
        setLanguage: (l) => update('language', l),
        setUnits: (u) => update('units', u),
        setAutoVisitRadius: (m) => update('autoVisitRadiusM', m),
        setAutoVisitEnabled: (v) => update('autoVisitEnabled', v),
      },
    [settings, update],
  );

  if (!value) return null; // o splash nativo continua visível durante a leitura (milissegundos)

  return (
    <SettingsContext.Provider value={value}>
      <I18nextProvider i18n={initI18n(value.settings.language)}>{children}</I18nextProvider>
    </SettingsContext.Provider>
  );
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings tem de ser usado dentro de <SettingsProvider>');
  return ctx;
}
