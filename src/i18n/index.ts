import uk from "./uk.json";
import ru from "./ru.json";
import en from "./en.json";

export type TranslationSchema = typeof uk;
export type SupportedLocale = "uk" | "ru" | "en";

const LOCALES: Record<SupportedLocale, TranslationSchema> = {
  uk,
  ru,
  en,
};

export const AVAILABLE_LANGUAGES: { code: SupportedLocale; nativeName: string }[] = [
  { code: "uk", nativeName: "Українська" },
  { code: "ru", nativeName: "Русский" },
  { code: "en", nativeName: "English" },
];

export function isSupportedLocale(code: string): code is SupportedLocale {
  return code in LOCALES;
}

export function getTranslations(locale: string): TranslationSchema {
  if (isSupportedLocale(locale)) {
    return LOCALES[locale];
  }
  return LOCALES.uk;
}
