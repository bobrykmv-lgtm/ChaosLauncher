import { invoke } from "@tauri-apps/api/core";
import type { ChaosLauncherConfig, MinecraftVersionItem } from "../types/launcher";

export interface JavaRuntimeEntry {
  version: string;
  major: number;
  path: string;
  installed: boolean;
  source: string;
}

export interface LaunchRequest {
  nickname: string;
  version: string;
  javaPath?: string;
  ramMb: number;
  serverAddress?: string;
  gameDir: string;
  jvmArgs?: string;
  gameArgs?: string;
  width: number;
  height: number;
  fullscreen: boolean;
}

export interface LaunchResult {
  pid: number;
  status: string;
  message: string;
}

export interface RepairReport {
  checkedFiles: number;
  repairedFiles: number;
  missingAssets: number;
  summary: string;
}

export const launcherApi = {
  loadConfig: () => invoke<ChaosLauncherConfig>("load_config"),
  saveConfig: (config: ChaosLauncherConfig) =>
    invoke<void>("save_config", { config }),
  fetchVersions: () => invoke<MinecraftVersionItem[]>("fetch_versions"),
  listJavaRuntimes: () => invoke<JavaRuntimeEntry[]>("list_java_runtimes"),
  ensureJavaRuntime: (major: number) =>
    invoke<JavaRuntimeEntry>("ensure_java_runtime", { major }),
  syncChaosSmpServer: (address: string, name: string, gameDir: string) =>
    invoke<void>("sync_chaossmp_server", { address, name, gameDir }),
  repairGameClient: (version: string, gameDir: string) =>
    invoke<RepairReport>("repair_game_client", { version, gameDir }),
  launchMinecraft: (request: LaunchRequest) =>
    invoke<LaunchResult>("launch_minecraft", { request }),
};
