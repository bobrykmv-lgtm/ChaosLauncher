import React, { useEffect, useState } from "react";
import { useLauncherState } from "./hooks/useLauncherState";
import type { ModLoaderType, TabId, ThemeId, VersionCategory } from "./types/launcher";

export default function App() {
  const {
    activeTab,
    setActiveTab,
    config,
    persistConfig,
    versions,
    javaRuntimes,
    statusMessage,
    activePid,
    isLaunching,
    isBusy,
    repairReport,
    t,
    refreshVersions,
    refreshJavaRuntimes,
    installJavaMajor,
    repairClient,
    launchGame,
  } = useLauncherState();

  const [versionFilter, setVersionFilter] = useState<VersionCategory | "all">("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", config.launcher.theme);
    document.documentElement.classList.toggle("no-animations", !config.launcher.animations);
  }, [config.launcher.theme, config.launcher.animations]);

  const filteredVersions = versions.filter((v) => {
    const matchesCategory = versionFilter === "all" || v.category === versionFilter;
    const matchesQuery = v.id.toLowerCase().includes(searchQuery.trim().toLowerCase());
    return matchesCategory && matchesQuery;
  });

  const navItems: { id: TabId; label: string }[] = [
    { id: "home", label: t["nav.home"] || "Головна" },
    { id: "chaossmp", label: t["nav.chaossmp"] || "ChaosSMP" },
    { id: "mods", label: t["nav.mods"] || "Моди та збірки" },
    { id: "java", label: t["nav.java"] || "Java Runtime" },
    { id: "settings", label: t["nav.settings"] || "Налаштування" },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-app)] text-[var(--text-main)]">
      <header className="h-14 px-5 border-b border-zinc-800 bg-[var(--bg-surface)] flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="font-bold tracking-wide text-lg text-[var(--accent)]">
            ChaosLauncher
          </span>
          <span className="text-xs px-2 py-0.5 rounded bg-zinc-800 text-zinc-300">
            {config.chaosSmp.address || "chaossmpgood.mcsh.gg"}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <label className="text-xs text-zinc-400" htmlFor="nickname-input">
            {t["launcher.nickname"] || "Нікнейм"}
          </label>
          <input
            id="nickname-input"
            type="text"
            value={config.launcher.name}
            onChange={(e) =>
              void persistConfig({
                ...config,
                launcher: { ...config.launcher, name: e.target.value },
              })
            }
            className="px-2.5 py-1 rounded bg-zinc-900 border border-zinc-700 text-sm w-40 focus:outline-none focus:border-[var(--accent)]"
          />
        </div>
      </header>

      <div className="flex-1 flex min-h-0">
        <aside className="w-56 border-r border-zinc-800 bg-[var(--bg-surface)] p-3 flex flex-col gap-1">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full text-left px-3 py-2 rounded text-sm font-medium transition ${
                  active
                    ? "bg-[var(--accent)] text-zinc-950"
                    : "text-zinc-300 hover:bg-zinc-800"
                }`}
              >
                {item.label}
              </button>
            );
          })}

          <div className="mt-auto pt-3 border-t border-zinc-800 text-xs text-zinc-400 space-y-1">
            <div>Версія: {config.minecraft.selectedVersion}</div>
            <div>RAM: {config.minecraft.allocatedRamMb} MB</div>
            {activePid !== null && (
              <div className="text-emerald-400">
                {t["status.pid"] || "Активний процес"}: PID {activePid}
              </div>
            )}
          </div>
        </aside>

        <main className="flex-1 p-6 overflow-y-auto space-y-6">
          {activeTab === "home" && (
            <section className="space-y-6">
              <div className="p-6 rounded-xl border border-zinc-800 bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-bold">{config.chaosSmp.name || "ChaosSMP"}</h1>
                  <p className="text-sm text-zinc-400 mt-1">
                    {config.chaosSmp.address} · Версія {config.minecraft.selectedVersion} · Java{" "}
                    {config.minecraft.selectedJavaVersion}
                  </p>
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void repairClient()}
                    className="px-4 py-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-sm font-medium disabled:opacity-50"
                  >
                    {t["action.repair"] || "Перевірити та відновити збірку"}
                  </button>
                  <button
                    type="button"
                    disabled={isLaunching}
                    onClick={() => void launchGame(true)}
                    className="px-5 py-2.5 rounded-lg bg-[var(--accent)] text-zinc-950 font-semibold text-sm disabled:opacity-50"
                  >
                    {isLaunching
                      ? t["action.launching"] || "Запуск..."
                      : t["action.playChaosSmp"] || "Грати на ChaosSMP"}
                  </button>
                  <button
                    type="button"
                    disabled={isLaunching}
                    onClick={() => void launchGame(false)}
                    className="px-4 py-2.5 rounded-lg bg-zinc-700 hover:bg-zinc-600 text-sm font-medium disabled:opacity-50"
                  >
                    {t["action.play"] || "Запустити гру"}
                  </button>
                </div>
              </div>

              <div className="p-5 rounded-xl border border-zinc-800 bg-[var(--bg-surface)] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-semibold">
                    {t["versions.title"] || "Вибір версії Minecraft"}
                  </h2>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Пошук версії..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="px-3 py-1.5 rounded bg-zinc-900 border border-zinc-700 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => void refreshVersions()}
                      className="px-3 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-sm"
                    >
                      {t["action.refresh"] || "Оновити"}
                    </button>
                  </div>
                </div>

                <div className="flex gap-2">
                  {(["all", "release", "snapshot", "old"] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setVersionFilter(cat)}
                      className={`px-3 py-1 rounded text-xs font-medium ${
                        versionFilter === cat
                          ? "bg-[var(--accent)] text-zinc-950"
                          : "bg-zinc-900 text-zinc-300"
                      }`}
                    >
                      {cat.toUpperCase()}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2 max-h-60 overflow-y-auto">
                  {filteredVersions.map((ver) => {
                    const selected = config.minecraft.selectedVersion === ver.id;
                    return (
                      <button
                        key={ver.id}
                        type="button"
                        onClick={() =>
                          void persistConfig({
                            ...config,
                            minecraft: {
                              ...config.minecraft,
                              selectedVersion: ver.id,
                              versionType: ver.category,
                              selectedJavaVersion: String(ver.recommendedJava),
                            },
                          })
                        }
                        className={`p-2 rounded border text-left text-xs ${
                          selected
                            ? "border-[var(--accent)] bg-zinc-800 text-[var(--accent)]"
                            : "border-zinc-800 bg-zinc-900 text-zinc-200 hover:border-zinc-700"
                        }`}
                      >
                        <div className="font-semibold">{ver.id}</div>
                        <div className="text-[10px] text-zinc-400">
                          {ver.category} · Java {ver.recommendedJava}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {repairReport && (
                <div className="p-4 rounded-xl border border-zinc-800 bg-[var(--bg-surface)] text-sm space-y-1">
                  <div className="font-semibold">
                    {t["repair.reportTitle"] || "Звіт відновлення збірки"}
                  </div>
                  <div className="text-zinc-300">{repairReport.summary}</div>
                  <div className="text-xs text-zinc-400">
                    Перевірено: {repairReport.checkedFiles} · Відновлено:{" "}
                    {repairReport.repairedFiles} · Відсутніх ассетів:{" "}
                    {repairReport.missingAssets}
                  </div>
                </div>
              )}
            </section>
          )}

          {activeTab === "chaossmp" && (
            <section className="p-6 rounded-xl border border-zinc-800 bg-[var(--bg-surface)] space-y-4 max-w-2xl">
              <h2 className="text-xl font-bold">
                {t["chaossmp.title"] || "Налаштування сервера ChaosSMP"}
              </h2>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Назва сервера</label>
                  <input
                    type="text"
                    value={config.chaosSmp.name}
                    onChange={(e) =>
                      void persistConfig({
                        ...config,
                        chaosSmp: { ...config.chaosSmp, name: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 rounded bg-zinc-900 border border-zinc-700 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Адреса сервера</label>
                  <input
                    type="text"
                    value={config.chaosSmp.address}
                    onChange={(e) =>
                      void persistConfig({
                        ...config,
                        chaosSmp: { ...config.chaosSmp, address: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 rounded bg-zinc-900 border border-zinc-700 text-sm"
                  />
                </div>
                <label className="flex items-center gap-2 text-sm text-zinc-300">
                  <input
                    type="checkbox"
                    checked={config.chaosSmp.autoAddToServerList}
                    onChange={(e) =>
                      void persistConfig({
                        ...config,
                        chaosSmp: {
                          ...config.chaosSmp,
                          autoAddToServerList: e.target.checked,
                        },
                      })
                    }
                  />
                  Автоматично додавати ChaosSMP у `servers.dat` перед запуском
                </label>
              </div>
            </section>
          )}

          {activeTab === "mods" && (
            <section className="p-6 rounded-xl border border-zinc-800 bg-[var(--bg-surface)] space-y-4 max-w-2xl">
              <h2 className="text-xl font-bold">Моди та завантажувач</h2>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Mod Loader</label>
                <select
                  value={config.minecraft.modLoader}
                  onChange={(e) =>
                    void persistConfig({
                      ...config,
                      minecraft: {
                        ...config.minecraft,
                        modLoader: e.target.value as ModLoaderType,
                      },
                    })
                  }
                  className="px-3 py-2 rounded bg-zinc-900 border border-zinc-700 text-sm"
                >
                  {(["vanilla", "fabric", "forge", "neoforge", "quilt"] as ModLoaderType[]).map(
                    (loader) => (
                      <option key={loader} value={loader}>
                        {loader}
                      </option>
                    )
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">JVM аргументи</label>
                <input
                  type="text"
                  value={config.minecraft.jvmArgs}
                  onChange={(e) =>
                    void persistConfig({
                      ...config,
                      minecraft: { ...config.minecraft, jvmArgs: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 rounded bg-zinc-900 border border-zinc-700 text-sm"
                />
              </div>
            </section>
          )}

          {activeTab === "java" && (
            <section className="p-6 rounded-xl border border-zinc-800 bg-[var(--bg-surface)] space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold">Java Runtime (8 / 17 / 21 / 25)</h2>
                <button
                  type="button"
                  onClick={() => void refreshJavaRuntimes()}
                  className="px-3 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-sm"
                >
                  Оновити список
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {[8, 17, 21, 25].map((major) => (
                  <button
                    key={major}
                    type="button"
                    disabled={isBusy}
                    onClick={() => void installJavaMajor(major)}
                    className="px-3 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-sm disabled:opacity-50"
                  >
                    Підготувати Java {major}
                  </button>
                ))}
              </div>

              <div className="space-y-2">
                {javaRuntimes.map((rt) => (
                  <div
                    key={`${rt.major}-${rt.path}`}
                    className="p-3 rounded bg-zinc-900 border border-zinc-800 flex items-center justify-between text-sm"
                  >
                    <div>
                      <span className="font-semibold">Java {rt.major}</span>{" "}
                      <span className="text-xs text-zinc-400">({rt.version})</span>
                      <div className="text-xs text-zinc-500">{rt.path}</div>
                    </div>
                    <span
                      className={`text-xs px-2 py-0.5 rounded ${
                        rt.installed
                          ? "bg-emerald-950 text-emerald-400"
                          : "bg-zinc-800 text-zinc-400"
                      }`}
                    >
                      {rt.installed ? "Встановлено" : "Не встановлено"}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {activeTab === "settings" && (
            <section className="p-6 rounded-xl border border-zinc-800 bg-[var(--bg-surface)] space-y-4 max-w-2xl">
              <h2 className="text-xl font-bold">Налаштування лаунчера</h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Мова інтерфейсу</label>
                  <select
                    value={config.launcher.language}
                    onChange={(e) =>
                      void persistConfig({
                        ...config,
                        launcher: {
                          ...config.launcher,
                          language: e.target.value as "uk" | "ru" | "en",
                        },
                      })
                    }
                    className="w-full px-3 py-2 rounded bg-zinc-900 border border-zinc-700 text-sm"
                  >
                    <option value="uk">Українська</option>
                    <option value="ru">Русский</option>
                    <option value="en">English</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Тема оформлення</label>
                  <select
                    value={config.launcher.theme}
                    onChange={(e) =>
                      void persistConfig({
                        ...config,
                        launcher: {
                          ...config.launcher,
                          theme: e.target.value as ThemeId,
                        },
                      })
                    }
                    className="w-full px-3 py-2 rounded bg-zinc-900 border border-zinc-700 text-sm"
                  >
                    <option value="chaos-dark">Chaos Dark</option>
                    <option value="midnight-slate">Midnight Slate</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-zinc-400 mb-1">
                    Виділена пам'ять RAM (MB)
                  </label>
                  <input
                    type="number"
                    min={1024}
                    max={32768}
                    step={512}
                    value={config.minecraft.allocatedRamMb}
                    onChange={(e) =>
                      void persistConfig({
                        ...config,
                        minecraft: {
                          ...config.minecraft,
                          allocatedRamMb: Number(e.target.value) || 4096,
                        },
                      })
                    }
                    className="w-full px-3 py-2 rounded bg-zinc-900 border border-zinc-700 text-sm"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm text-zinc-300">
                <input
                  type="checkbox"
                  checked={config.launcher.animations}
                  onChange={(e) =>
                    void persistConfig({
                      ...config,
                      launcher: { ...config.launcher, animations: e.target.checked },
                    })
                  }
                />
                Увімкнути анімації інтерфейсу
              </label>
            </section>
          )}
        </main>
      </div>

      <footer className="h-8 px-5 border-t border-zinc-800 bg-[var(--bg-surface)] flex items-center justify-between text-xs text-zinc-400">
        <span>{statusMessage}</span>
        <span>ChaosLauncher v0.1.0</span>
      </footer>
    </div>
  );
}
