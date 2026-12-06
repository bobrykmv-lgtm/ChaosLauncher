import { useCallback, useEffect, useMemo, useState } from "react";
import { getTranslations, isSupportedLocale, type SupportedLocale } from "../i18n";
import {
  getDefaultGameDir,
  getJavaRuntimes,
  getMinecraftVersions,
  installOrSelectJava,
  launchMinecraft,
  mapVersionCategory,
  prepareMinecraftVersion,
  repairMinecraft,
  syncChaosSmpServer,
  type JavaRuntimeDto,
  type ManifestVersionDto,
  type RepairReportDto,
} from "../services/launcherApi";
import type {
  ChaosLauncherConfig,
  MinecraftVersionItem,
} from "../types/launcher";

const STORAGE_KEY = "chaos_launcher_config_v1";

const DEFAULT_CONFIG: ChaosLauncherConfig = {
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
    selectedVersion: "1.21.11",
    versionType: "release",
    modLoader: "vanilla",
    allocatedRamMb: 4096,
    resolution: {
      width: 1280,
      height: 720,
      fullscreen: false,
    },
    jvmArgs: "-XX:+UseG1GC -XX:+ParallelRefProcEnabled",
    gameArgs: "",
    gameDir: "",
    selectedJavaVersion: "21",
  },
  chaosSmp: {
    name: "ChaosSMP",
    address: "chaossmpgood.mcsh.gg",
    version: "1.21.11",
    autoAddToServerList: true,
  },
};

function inferRecommendedJava(versionId: string, manifestMajor?: number): 8 | 17 | 21 | 25 {
  if (manifestMajor === 8 || manifestMajor === 17 || manifestMajor === 21 || manifestMajor === 25) {
    return manifestMajor;
  }
  const parts = versionId.split(".").map((n) => Number.parseInt(n, 10));
  if (parts.length >= 2 && parts[0] === 1) {
    const minor = parts[1];
    const patch = parts[2] ?? 0;
    if (minor >= 21 && patch >= 5) return 25;
    if (minor >= 21) return 21;
    if (minor >= 18) return 17;
  }
  return 8;
}

function loadSavedConfig(): ChaosLauncherConfig {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<ChaosLauncherConfig>;
    const lang: SupportedLocale =
      parsed.launcher?.language && isSupportedLocale(parsed.launcher.language)
        ? parsed.launcher.language
        : DEFAULT_CONFIG.launcher.language;

    return {
      launcher: {
        ...DEFAULT_CONFIG.launcher,
        ...parsed.launcher,
        language: lang,
      },
      minecraft: {
        ...DEFAULT_CONFIG.minecraft,
        ...parsed.minecraft,
        resolution: {
          ...DEFAULT_CONFIG.minecraft.resolution,
          ...parsed.minecraft?.resolution,
        },
      },
      chaosSmp: {
        ...DEFAULT_CONFIG.chaosSmp,
        ...parsed.chaosSmp,
      },
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export function useLauncherState() {
  const [config, setConfig] = useState<ChaosLauncherConfig>(() => loadSavedConfig());
  const [versions, setVersions] = useState<MinecraftVersionItem[]>([]);
  const [javaRuntimes, setJavaRuntimes] = useState<JavaRuntimeDto[]>([]);
  const [isLoadingMeta, setIsLoadingMeta] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [lastRepairReport, setLastRepairReport] = useState<RepairReportDto | null>(null);
  const [activeGamePid, setActiveGamePid] = useState<number | null>(null);

  const t = useMemo(() => getTranslations(config.launcher.language), [config.launcher.language]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Ігноруємо помилки квоти сховища
    }
  }, [config]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", config.launcher.theme);
    document.documentElement.classList.toggle("no-animations", !config.launcher.animations);
  }, [config.launcher.theme, config.launcher.animations]);

  const refreshEnvironment = useCallback(async () => {
    setIsLoadingMeta(true);
    setErrorMessage("");
    try {
      const [defaultDir, rawVersions, runtimes] = await Promise.all([
        getDefaultGameDir().catch(() => config.minecraft.gameDir),
        getMinecraftVersions().catch((): ManifestVersionDto[] => []),
        getJavaRuntimes().catch((): JavaRuntimeDto[] => []),
      ]);

      setConfig((prev) => ({
        ...prev,
        minecraft: {
          ...prev.minecraft,
          gameDir: prev.minecraft.gameDir || defaultDir,
        },
      }));

      if (rawVersions.length > 0) {
        const mapped: MinecraftVersionItem[] = rawVersions.map((v) => ({
          id: v.id,
          category: mapVersionCategory(v.version_type),
          releaseTime: v.release_time,
          recommendedJava: inferRecommendedJava(v.id, v.java_version?.major_version),
        }));
        setVersions(mapped);
      }

      setJavaRuntimes(runtimes);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setIsLoadingMeta(false);
    }
  }, [config.minecraft.gameDir]);

  useEffect(() => {
    void refreshEnvironment();
  }, [refreshEnvironment]);

  const updateLauncherSettings = useCallback(
    (patch: Partial<ChaosLauncherConfig["launcher"]>) => {
      setConfig((prev) => ({
        ...prev,
        launcher: { ...prev.launcher, ...patch },
      }));
    },
    []
  );

  const updateMinecraftSettings = useCallback(
    (patch: Partial<ChaosLauncherConfig["minecraft"]>) => {
      setConfig((prev) => ({
        ...prev,
        minecraft: { ...prev.minecraft, ...patch },
      }));
    },
    []
  );

  const updateChaosSmpSettings = useCallback(
    (patch: Partial<ChaosLauncherConfig["chaosSmp"]>) => {
      setConfig((prev) => ({
        ...prev,
        chaosSmp: { ...prev.chaosSmp, ...patch },
      }));
    },
    []
  );

  const syncChaosSmp = useCallback(async () => {
    setIsBusy(true);
    setErrorMessage("");
    try {
      const updated = await syncChaosSmpServer(config.minecraft.gameDir || undefined);
      setStatusMessage(
        updated
          ? `Сервер ${config.chaosSmp.name} (${config.chaosSmp.address}) додано до servers.dat`
          : `Сервер ${config.chaosSmp.name} (${config.chaosSmp.address}) уже є у servers.dat`
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setIsBusy(false);
    }
  }, [config.chaosSmp.address, config.chaosSmp.name, config.minecraft.gameDir]);

  const repairBuild = useCallback(async () => {
    setIsBusy(true);
    setErrorMessage("");
    try {
      const report = await repairMinecraft(
        config.minecraft.selectedVersion,
        config.chaosSmp.autoAddToServerList,
        config.minecraft.gameDir || undefined
      );
      setLastRepairReport(report);
      setStatusMessage(`Збірку ${report.version_id} перевірено та відновлено`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setIsBusy(false);
    }
  }, [
    config.chaosSmp.autoAddToServerList,
    config.minecraft.gameDir,
    config.minecraft.selectedVersion,
  ]);

  const launchGame = useCallback(async (directToChaosSmp = false) => {
    setIsBusy(true);
    setErrorMessage("");
    try {
      const versionId = directToChaosSmp
        ? config.chaosSmp.version
        : config.minecraft.selectedVersion;

      const prepared = await prepareMinecraftVersion(
        versionId,
        config.minecraft.gameDir || undefined
      );

      if (config.chaosSmp.autoAddToServerList || directToChaosSmp) {
        await syncChaosSmpServer(config.minecraft.gameDir || undefined).catch(() => false);
      }

      const targetJavaMajor =
        Number.parseInt(config.minecraft.selectedJavaVersion, 10) || prepared.recommended_java;

      let runtime = javaRuntimes.find(
        (r) => r.major_version === targetJavaMajor && r.installed
      );

      if (!runtime) {
        runtime = await installOrSelectJava(targetJavaMajor);
        setJavaRuntimes((prev) => {
          const others = prev.filter((item) => item.major_version !== runtime!.major_version);
          return [...others, runtime!].sort((a, b) => a.major_version - b.major_version);
        });
      }

      const result = await launchMinecraft({
        java_executable: runtime.executable_path,
        game_dir: config.minecraft.gameDir,
        client_jar_path: prepared.client_jar_path,
        main_class: prepared.main_class,
        player_name: config.launcher.name.trim() || "Player",
        version_id: prepared.id,
        allocated_ram_mb: config.minecraft.allocatedRamMb,
        width: config.minecraft.resolution.width,
        height: config.minecraft.resolution.height,
        fullscreen: config.minecraft.resolution.fullscreen,
        jvm_args: config.minecraft.jvmArgs,
        game_args: config.minecraft.gameArgs,
        quick_play_server: directToChaosSmp ? config.chaosSmp.address : null,
      });

      setActiveGamePid(result.pid);
      setStatusMessage(`Minecraft ${result.version_id} запущено (PID: ${result.pid})`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setIsBusy(false);
    }
  }, [config, javaRuntimes]);

  return {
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
  };
}
