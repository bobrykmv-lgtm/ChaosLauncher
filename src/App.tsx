import React, { useMemo, useState } from "react";
import { useLauncherState } from "./hooks/useLauncherState";
import type { SupportedLocale } from "./i18n";
import type { TabId, ThemeId, VersionCategory } from "./types/launcher";

const NAV_ITEMS: { id: TabId; labelKey: string; fallback: string }[] = [
  { id: "home", labelKey: "nav.home", fallback: "Головна" },
  { id: "chaossmp", labelKey: "nav.chaossmp", fallback: "ChaosSMP" },
  { id: "mods", labelKey: "nav.mods", fallback: "Моди та збірки" },
  { id: "java", labelKey: "nav.java", fallback: "Java Runtime" },
  { id: "settings", labelKey: "nav.settings", fallback: "Налаштування" },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>("home");
  const [versionFilter, setVersionFilter] = useState<VersionCategory | "all">("all");

  const {
    config,
    t,
    versions,
    javaRuntimes,
    isLoadingMeta,
    isBusy,
    statusMessage,
    errorMessage,
    lastRepairReport,
    activeGamePid,
    refreshEnvironment,
    updateLauncherSettings,
    updateMinecraftSettings,
    updateChaosSmpSettings,
    syncChaosSmp,
    repairBuild,
    launchGame,
  } = useLauncherState();

  const tr = (key: string, fallback: string) => t[key] ?? fallback;

  const filteredVersions = useMemo(() => {
    const base =
      versionFilter === "all"
        ? versions
        : versions.filter((v) => v.category === versionFilter);
    return base.slice(0, 60);
  }, [versions, versionFilter]);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      {/* Верхня панель */}
      <header className="h-14 px-5 border-b border-zinc-800/80 bg-zinc-900/70 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-400/40 flex items-center justify-center font-bold text-amber-400">
            C
          </div>
          <div>
            <h1 className="text-sm font-semibold tracking-wide">ChaosLauncher</h1>
            <p className="text-[11px] text-zinc-400">
              {config.chaosSmp.name} • {config.chaosSmp.address} • {config.chaosSmp.version}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs text-zinc-400" htmlFor="player-nickname">
            {tr("launcher.nickname", "Нікнейм")}:
          </label>
          <input
            id="player-nickname"
            type="text"
            value={config.launcher.name}
            onChange={(e) => updateLauncherSettings({ name: e.target.value })}
            className="w-36 px-2.5 py-1 text-xs rounded-md bg-zinc-800 border border-zinc-700 text-zinc-100 focus:outline-none focus:border-amber-400"
            placeholder="Player"
          />

          <select
            aria-label="Language"
            value={config.launcher.language}
            onChange={(e) =>
              updateLauncherSettings({ language: e.target.value as SupportedLocale })
            }
            className="px-2 py-1 text-xs rounded-md bg-zinc-800 border border-zinc-700 text-zinc-100"
          >
            <option value="uk">UK</option>
            <option value="ru">RU</option>
            <option value="en">EN</option>
          </select>
        </div>
      </header>

      {/* Основний макет */}
      <div className="flex-1 flex min-h-0">
        {/* Бічна навігація */}
        <aside className="w-52 border-r border-zinc-800/80 bg-zinc-900/40 p-3 flex flex-col justify-between">
          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium transition ${
                    isActive
                      ? "bg-amber-500 text-zinc-950"
                      : "text-zinc-300 hover:bg-zinc-800/70"
                  }`}
                >
                  {tr(item.labelKey, item.fallback)}
                </button>
              );
            })}
          </nav>

          <div className="p-2.5 rounded-lg bg-zinc-900 border border-zinc-800 text-[11px] space-y-1">
            <div className="text-zinc-400">{tr("status.pid", "Активний процес")}:</div>
            <div className="font-mono text-zinc-200">
              {activeGamePid ? `PID ${activeGamePid}` : "—"}
            </div>
          </div>
        </aside>

        {/* Робоча область */}
        <main className="flex-1 p-6 overflow-y-auto space-y-5">
          {errorMessage && (
            <div className="p-3 rounded-lg bg-red-950/60 border border-red-700/70 text-xs text-red-200">
              {errorMessage}
            </div>
          )}

          {statusMessage && !errorMessage && (
            <div className="p-3 rounded-lg bg-emerald-950/50 border border-emerald-700/60 text-xs text-emerald-200">
              {statusMessage}
            </div>
          )}

          {activeTab === "home" && (
            <section className="space-y-5">
              <div className="p-5 rounded-xl bg-zinc-900/80 border border-zinc-800 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-xs uppercase tracking-wider text-amber-400 font-semibold">
                    {config.chaosSmp.name}
                  </div>
                  <h2 className="text-xl font-bold">
                    Minecraft {config.minecraft.selectedVersion}
                  </h2>
                  <p className="text-xs text-zinc-400">
                    {tr("home.serverHint", "Сервер спільноти")}: {config.chaosSmp.address} • RAM:{" "}
                    {config.minecraft.allocatedRamMb} MB • Java {config.minecraft.selectedJavaVersion}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void repairBuild()}
                    className="px-3.5 py-2.5 rounded-lg text-xs font-medium bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 disabled:opacity-50"
                  >
                    {tr("action.repair", "Проверить и восстановить сборку")}
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void launchGame(true)}
                    className="px-3.5 py-2.5 rounded-lg text-xs font-semibold bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/40 disabled:opacity-50"
                  >
                    {tr("action.playChaosSmp", "Грати на ChaosSMP")}
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void launchGame(false)}
                    className="px-5 py-2.5 rounded-lg text-xs font-bold bg-amber-500 hover:bg-amber-400 text-zinc-950 disabled:opacity-50"
                  >
                    {isBusy
                      ? tr("action.launching", "Запуск...")
                      : tr("action.play", "Запустити гру")}
                  </button>
                </div>
              </div>

              {/* Вибір версії */}
              <div className="p-4 rounded-xl bg-zinc-900/60 border border-zinc-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">
                    {tr("versions.title", "Вибір версії Minecraft")}
                  </h3>

                  <div className="flex items-center gap-1.5 text-xs">
                    {(["all", "release", "snapshot", "old"] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setVersionFilter(cat)}
                        className={`px-2.5 py-1 rounded-md border ${
                          versionFilter === cat
                            ? "bg-zinc-100 text-zinc-950 border-zinc-100"
                            : "bg-zinc-800/70 text-zinc-300 border-zinc-700"
                        }`}
                      >
                        {cat}
                      </button>
                    ))}

                    <button
                      type="button"
                      onClick={() => void refreshEnvironment()}
                      disabled={isLoadingMeta}
                      className="ml-2 px-2.5 py-1 rounded-md bg-zinc-800 hover:bg-zinc-700 border border-zinc-700"
                    >
                      {isLoadingMeta ? "..." : tr("action.refresh", "Оновити")}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2 max-h-60 overflow-y-auto pr-1">
                  {filteredVersions.length > 0 ? (
                    filteredVersions.map((ver) => {
                      const selected = config.minecraft.selectedVersion === ver.id;
                      return (
                        <button
                          key={ver.id}
                          type="button"
                          onClick={() =>
                            updateMinecraftSettings({
                              selectedVersion: ver.id,
                              versionType: ver.category,
                              selectedJavaVersion: String(ver.recommendedJava),
                            })
                          }
                          className={`p-2 rounded-lg text-left border transition ${
                            selected
                              ? "bg-amber-500/20 border-amber-400 text-amber-200"
                              : "bg-zinc-800/50 border-zinc-800 hover:border-zinc-700 text-zinc-200"
                          }`}
                        >
                          <div className="text-xs font-semibold truncate">{ver.id}</div>
                          <div className="text-[10px] text-zinc-400">
                            {ver.category} • Java {ver.recommendedJava}
                          </div>
                        </button>
                      );
                    })
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        updateMinecraftSettings({
                          selectedVersion: config.chaosSmp.version,
                          versionType: "release",
                        })
                      }
                      className="p-2.5 rounded-lg text-left border bg-amber-500/20 border-amber-400 text-amber-200"
                    >
                      <div className="text-xs font-semibold">{config.chaosSmp.version}</div>
                      <div className="text-[10px] text-zinc-400">release • Java 21/25</div>
                    </button>
                  )}
                </div>
              </div>

              {lastRepairReport && (
                <div className="p-4 rounded-xl bg-zinc-900/60 border border-zinc-800 text-xs space-y-1">
                  <div className="font-semibold text-zinc-200">
                    {tr("repair.reportTitle", "Звіт відновлення збірки")} ({lastRepairReport.version_id})
                  </div>
                  <div className="text-zinc-400">
                    JAR оновлено: {lastRepairReport.repaired_client_jar ? "Так" : "Ні"} • servers.dat оновлено:{" "}
                    {lastRepairReport.server_list_updated ? "Так" : "Ні"} • Рекомендована Java:{" "}
                    {lastRepairReport.recommended_java}
                  </div>
                </div>
              )}
            </section>
          )}

          {activeTab === "chaossmp" && (
            <section className="p-5 rounded-xl bg-zinc-900/80 border border-zinc-800 space-y-4 max-w-2xl">
              <h2 className="text-base font-bold">
                {tr("chaossmp.title", "Налаштування сервера ChaosSMP")}
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-zinc-400 mb-1">Назва сервера</label>
                  <input
                    type="text"
                    value={config.chaosSmp.name}
                    onChange={(e) => updateChaosSmpSettings({ name: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-zinc-800 border border-zinc-700"
                  />
                </div>

                <div>
                  <label className="block text-zinc-400 mb-1">IP-адреса</label>
                  <input
                    type="text"
                    value={config.chaosSmp.address}
                    onChange={(e) => updateChaosSmpSettings({ address: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-zinc-800 border border-zinc-700"
                  />
                </div>

                <div>
                  <label className="block text-zinc-400 mb-1">Версія сервера</label>
                  <input
                    type="text"
                    value={config.chaosSmp.version}
                    onChange={(e) => updateChaosSmpSettings({ version: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-zinc-800 border border-zinc-700"
                  />
                </div>

                <div className="flex items-end pb-1">
                  <label className="flex items-center gap-2 cursor-pointer text-zinc-200">
                    <input
                      type="checkbox"
                      checked={config.chaosSmp.autoAddToServerList}
                      onChange={(e) =>
                        updateChaosSmpSettings({ autoAddToServerList: e.target.checked })
                      }
                      className="rounded border-zinc-600 bg-zinc-800"
                    />
                    <span>Автоматично додавати у servers.dat</span>
                  </label>
                </div>
              </div>

              <div className="flex items-center gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void syncChaosSmp()}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-zinc-800 hover:bg-zinc-700 border border-zinc-700"
                >
                  Синхронізувати servers.dat
                </button>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void launchGame(true)}
                  className="px-4 py-2 rounded-lg text-xs font-bold bg-amber-500 hover:bg-amber-400 text-zinc-950"
                >
                  Підключитися до ChaosSMP
                </button>
              </div>
            </section>
          )}

          {activeTab === "java" && (
            <section className="p-5 rounded-xl bg-zinc-900/80 border border-zinc-800 space-y-4 max-w-2xl">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold">Java Runtime (8, 17, 21, 25)</h2>
                <button
                  type="button"
                  onClick={() => void refreshEnvironment()}
                  className="px-3 py-1.5 rounded-lg text-xs bg-zinc-800 hover:bg-zinc-700 border border-zinc-700"
                >
                  Оновити список
                </button>
              </div>

              <div className="space-y-2">
                {([8, 17, 21, 25] as const).map((major) => {
                  const found = javaRuntimes.find((r) => r.major_version === major);
                  const isSelected = config.minecraft.selectedJavaVersion === String(major);

                  return (
                    <div
                      key={major}
                      className="p-3 rounded-lg bg-zinc-800/60 border border-zinc-800 flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="font-semibold">
                          Java {major}{" "}
                          {found?.installed ? (
                            <span className="text-emerald-400 font-normal">• Встановлено</span>
                          ) : (
                            <span className="text-zinc-400 font-normal">• Не встановлено</span>
                          )}
                        </div>
                        <div className="text-[11px] text-zinc-400 truncate max-w-md">
                          {found?.executable_path || "Автозавантаження при потребі"}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            updateMinecraftSettings({ selectedJavaVersion: String(major) })
                          }
                          className={`px-2.5 py-1.5 rounded-md border ${
                            isSelected
                              ? "bg-amber-500 text-zinc-950 border-amber-500 font-semibold"
                              : "bg-zinc-900 text-zinc-300 border-zinc-700"
                          }`}
                        >
                          {isSelected ? "Обрано" : "Обрати"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {(activeTab === "mods" || activeTab === "settings") && (
            <section className="p-5 rounded-xl bg-zinc-900/80 border border-zinc-800 space-y-4 max-w-2xl text-xs">
              <h2 className="text-base font-bold">
                {activeTab === "mods"
                  ? "Параметри запуску та збірки"
                  : "Налаштування ChaosLauncher"}
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-zinc-400 mb-1">Виділена RAM (МБ)</label>
                  <input
                    type="number"
                    min={512}
                    step={512}
                    value={config.minecraft.allocatedRamMb}
                    onChange={(e) =>
                      updateMinecraftSettings({
                        allocatedRamMb: Math.max(512, Number(e.target.value) || 4096),
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-zinc-800 border border-zinc-700"
                  />
                </div>

                <div>
                  <label className="block text-zinc-400 mb-1">Тема інтерфейсу</label>
                  <select
                    value={config.launcher.theme}
                    onChange={(e) =>
                      updateLauncherSettings({ theme: e.target.value as ThemeId })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-zinc-800 border border-zinc-700"
                  >
                    <option value="chaos-dark">chaos-dark</option>
                    <option value="midnight-slate">midnight-slate</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-zinc-400 mb-1">Шлях до папки гри</label>
                  <input
                    type="text"
                    value={config.minecraft.gameDir}
                    onChange={(e) => updateMinecraftSettings({ gameDir: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-zinc-800 border border-zinc-700 font-mono"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-zinc-400 mb-1">Аргументи JVM</label>
                  <input
                    type="text"
                    value={config.minecraft.jvmArgs}
                    onChange={(e) => updateMinecraftSettings({ jvmArgs: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-zinc-800 border border-zinc-700 font-mono"
                  />
                </div>
              </div>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
