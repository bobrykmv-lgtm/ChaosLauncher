export type SupportedLocale = "uk" | "ru" | "en";

const SUPPORTED_LOCALES: readonly SupportedLocale[] = ["uk", "ru", "en"];

export function isSupportedLocale(value: string): value is SupportedLocale {
  return (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

const UK: Record<string, string> = {
  "nav.home": "Головна",
  "nav.chaossmp": "ChaosSMP",
  "nav.mods": "Моди та збірки",
  "nav.java": "Java Runtime",
  "nav.settings": "Налаштування",
  "launcher.nickname": "Нікнейм",
  "status.pid": "Активний процес",
  "home.serverHint": "Сервер спільноти",
  "action.repair": "Перевірити та відновити збірку",
  "action.playChaosSmp": "Грати на ChaosSMP",
  "action.play": "Запустити гру",
  "action.launching": "Запуск...",
  "action.refresh": "Оновити",
  "versions.title": "Вибір версії Minecraft",
  "repair.reportTitle": "Звіт відновлення збірки",
  "chaossmp.title": "Налаштування сервера ChaosSMP",
};

const RU: Record<string, string> = {
  "nav.home": "Главная",
  "nav.chaossmp": "ChaosSMP",
  "nav.mods": "Моды и сборки",
  "nav.java": "Java Runtime",
  "nav.settings": "Настройки",
  "launcher.nickname": "Никнейм",
  "status.pid": "Активный процесс",
  "home.serverHint": "Сервер сообщества",
  "action.repair": "Проверить и восстановить сборку",
  "action.playChaosSmp": "Играть на ChaosSMP",
  "action.play": "Запустить игру",
  "action.launching": "Запуск...",
  "action.refresh": "Обновить",
  "versions.title": "Выбор версии Minecraft",
  "repair.reportTitle": "Отчёт восстановления сборки",
  "chaossmp.title": "Настройки сервера ChaosSMP",
};

const EN: Record<string, string> = {
  "nav.home": "Home",
  "nav.chaossmp": "ChaosSMP",
  "nav.mods": "Mods & Profiles",
  "nav.java": "Java Runtime",
  "nav.settings": "Settings",
  "launcher.nickname": "Nickname",
  "status.pid": "Active Process",
  "home.serverHint": "Community Server",
  "action.repair": "Verify & Repair Build",
  "action.playChaosSmp": "Play on ChaosSMP",
  "action.play": "Launch Game",
  "action.launching": "Launching...",
  "action.refresh": "Refresh",
  "versions.title": "Select Minecraft Version",
  "repair.reportTitle": "Build Repair Report",
  "chaossmp.title": "ChaosSMP Server Settings",
};

const DICTIONARIES: Record<SupportedLocale, Record<string, string>> = {
  uk: UK,
  ru: RU,
  en: EN,
};

export function getTranslations(locale: SupportedLocale): Record<string, string> {
  return DICTIONARIES[locale] ?? UK;
}
