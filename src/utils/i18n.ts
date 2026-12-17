import translations from '../locales/translations.json';

export type AppLanguage = 'it' | 'en';

export const TRANSLATIONS: Record<AppLanguage, Record<string, string>> = translations;

export function t(lang: AppLanguage, key: string): string {
  return TRANSLATIONS[lang]?.[key] || TRANSLATIONS.it[key] || key;
}
