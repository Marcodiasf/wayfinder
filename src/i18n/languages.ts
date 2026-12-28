export const LANGUAGES = ['pt-PT', 'es', 'en'] as const;
export type LanguageCode = (typeof LANGUAGES)[number];

/** Nome de cada idioma no próprio idioma (para o seletor). */
export const LANGUAGE_NAMES: Record<LanguageCode, string> = {
  'pt-PT': 'Português (Portugal)',
  es: 'Español',
  en: 'English',
};

export function isLanguageCode(value: unknown): value is LanguageCode {
  return typeof value === 'string' && (LANGUAGES as readonly string[]).includes(value);
}

/** Escolhe o idioma da app a partir do código de idioma do dispositivo (ex.: "pt", "es", "en"). */
export function languageFromDevice(languageCode: string | null | undefined): LanguageCode {
  switch ((languageCode ?? '').toLowerCase().slice(0, 2)) {
    case 'pt':
      return 'pt-PT';
    case 'es':
      return 'es';
    default:
      return 'en';
  }
}
