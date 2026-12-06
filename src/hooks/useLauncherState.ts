import { useCallback, useEffect, useMemo, useState } from "react";
import { getTranslations, isSupportedLocale, type SupportedLocale } from "../i18n";
import {
  launcherApi,
  type JavaRuntimeEntry,
  type RepairReport,
} from "../services/launcherApi";
import type {
  ChaosLauncherConfig,
  MinecraftVersionItem,
  TabId,
} from "../types/launcher";

export const DEFAULT_CONFIG: ChaosLauncherConfig = {
  launcher: {
    name: "Player",
    language: "uk",
    theme: "chaos-dark",
    animations: true,
    closeOnLaunch: false,
    autoCheckUpdates: true,
    telemetryEnabled: false,
  },
  minecraft: {
    selectedVersion: "1.21.4",
    versionType: "release",
    modLoader: "vanilla",
    allocatedRamMb: 4096,
    resolution: {
      width: 1280,
      height: 720,
      fullscreen: false,
    },
    jvmArgs: "-XX:+UnlockExperimentalVMOptions -XX:+UseG1GC",
    gameArgs: "",
    gameDir: "",
    selectedJavaVersion: "21",
  },
  chaosSmp: {
    name: "ChaosSMP",
    address: "chaossmpgood.mcsh.gg",
    version: "1.21.4",
    autoAddToServerList: true,
  },
};

export function useLauncherState() {
  const [activeTab, setActiveTab] = useState<TabId>("home");
  const [config, setConfig] = useState<ChaosLauncherConfig>(DEFAULT_CONFIG);
  const [versions, setVersions] = useState<MinecraftVersionItem[]>([]);
  const [javaRuntimes, setJavaRuntimes] = useState<JavaRuntimeEntry[]>([]);
  const [statusMessage, setStatusMessage] = useState<string>("Готово до роботи");
  const [activePid, setActivePid] = useState<number | null>(null);
  const [isLaunching, setIsLaunching] = useState<boolean>(false);
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [repairReport, setRepairReport] = useState<RepairReport | null>(null);

  const locale: SupportedLocale = isSupportedLocale(config.launcher.language)
    ? config.launcher.language
    : "uk";

  const t = useMemo(() => getTranslations(locale), [locale]);

  const persistConfig = useCallback(async (nextConfig: ChaosLauncherConfig) => {
    setConfig(nextConfig);
    try {
      await launcherApi.saveConfig(nextConfig);
    } catch {
      // Працюємо локально, якщо команда ще не зареєстрована
    }
  }, []);

  const refreshVersions = useCallback(async () => {
    setIsBusy(true);
    try {
      const list = await launcherApi.fetchVersions();
      setVersions(list);
      setStatusMessage(`Завантажено версій: ${list.length}`);
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : "Не вдалося завантажити версії"
      );
    } finally {
      setIsBusy(false);
    }
  }, []);

  const refreshJavaRuntimes = useCallback(async () => {
    setIsBusy(true);
    try {
      const runtimes = await launcherApi.listJavaRuntimes();
      setJavaRuntimes(runtimes);
      setStatusMessage(`Знайдено Java runtime: ${runtimes.length}`);
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : "Не вдалося отримати список Java"
      );
    } finally {
      setIsBusy(false);
    }
  }, []);

  const installJavaMajor = useCallback(async (major: number) => {
    setIsBusy(true);
    setStatusMessage(`Встановлення Java ${major}...`);
    try {
      const entry = await launcherApi.ensureJavaRuntime(major);
      setJavaRuntimes((prev) => {
        const filtered = prev.filter((item) => item.major !== entry.major);
        return [...filtered, entry].sort((a, b) => a.major - b.major);
      });
      setStatusMessage(`Java ${entry.major} готова до використання`);
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : `Помилка встановлення Java ${major}`
      );
    } finally {
      setIsBusy(false);
    }
  }, []);

  const repairClient = useCallback(async () => {
    setIsBusy(true);
    setStatusMessage("Перевірка та відновлення клієнта...");
    try {
      const report = await launcherApi.repairGameClient(
        config.minecraft.selectedVersion,
        config.minecraft.gameDir
      );
      setRepairReport(report);
      setStatusMessage(report.summary || "Перевірку завершено");
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : "Помилка під час відновлення збірки"
      );
    } finally {
      setIsBusy(false);
    }
  }, [config.minecraft.gameDir, config.minecraft.selectedVersion]);

  const launchGame = useCallback(
    async (withChaosSmp: boolean) => {
      setIsLaunching(true);
      const targetAddress = withChaosSmp
        ? config.chaosSmp.address || "chaossmpgood.mcsh.gg"
        : undefined;

      setStatusMessage(
        withChaosSmp
          ? `Підключення до ${targetAddress}...`
          : `Запуск Minecraft ${config.minecraft.selectedVersion}...`
      );

      try {
        if (withChaosSmp && config.chaosSmp.autoAddToServerList) {
          await launcherApi.syncChaosSmpServer(
            targetAddress!,
            config.chaosSmp.name || "ChaosSMP",
            config.minecraft.gameDir
          );
        }

        const matchedJava = javaRuntimes.find(
          (j) => String(j.major) === config.minecraft.selectedJavaVersion
        );

        const result = await launcherApi.launchMinecraft({
          nickname: config.launcher.name || "Player",
          version: config.minecraft.selectedVersion,
          javaPath: matchedJava?.path,
          ramMb: config.minecraft.allocatedRamMb,
          serverAddress: targetAddress,
          gameDir: config.minecraft.gameDir,
          jvmArgs: config.minecraft.jvmArgs,
          gameArgs: config.minecraft.gameArgs,
          width: config.minecraft.resolution.width,
          height: config.minecraft.resolution.height,
          fullscreen: config.minecraft.resolution.fullscreen,
        });

        setActivePid(result.pid);
        setStatusMessage(result.message || `Запущено (PID ${result.pid})`);
      } catch (err) {
        setStatusMessage(
          err instanceof Error ? err.message : "Не вдалося запустити гру"
        );
      } finally {
        setIsLaunching(false);
      }
    },
    [config, javaRuntimes]
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const loaded = await launcherApi.loadConfig();
        if (mounted && loaded) {
          setConfig({
            ...DEFAULT_CONFIG,
            ...loaded,
            launcher: { ...DEFAULT_CONFIG.launcher, ...loaded.launcher },
            minecraft: {
              ...DEFAULT_CONFIG.minecraft,
              ...loaded.minecraft,
              resolution: {
                ...DEFAULT_CONFIG.minecraft.resolution,
                ...loaded.minecraft?.resolution,
              },
            },
            chaosSmp: { ...DEFAULT_CONFIG.chaosSmp, ...loaded.chaosSmp },
          });
        }
      } catch {
        // Використовуємо DEFAULT_CONFIG
      }
      if (mounted) {
        void refreshVersions();
        void refreshJavaRuntimes();
      }
    })();
    return () => {
      mounted = false;
    };
  }, [refreshJavaRuntimes, refreshVersions]);

  return {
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
  };
}
