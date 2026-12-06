import type { SupportedLocale } from "../i18n";

export type TabId = "home" | "chaossmp" | "mods" | "java" | "settings";

export type ThemeId = "chaos-dark" | "midnight-slate";

export type VersionCategory = "release" | "snapshot" | "old";

export type ModLoaderType = "vanilla" | "fabric" | "forge" | "neoforge" | "quilt";

export interface LauncherSettings {
  name: string;
  language: SupportedLocale;
  theme: ThemeId;
  animations: boolean;
  closeOnLaunch: boolean;
  autoCheckUpdates: boolean;
  telemetryEnabled: boolean;
}

export interface GameResolution {
  width: number;
  height: number;
  fullscreen: boolean;
}

export interface MinecraftSettings {
  selectedVersion: string;
  versionType: VersionCategory;
  modLoader: ModLoaderType;
  allocatedRamMb: number;
  resolution: GameResolution;
  jvmArgs: string;
  gameArgs: string;
  gameDir: string;
  selectedJavaVersion: string;
}

export interface ChaosSmpSettings {
  name: string;
  address: string;
  version: string;
  autoAddToServerList: boolean;
}

export interface ChaosLauncherConfig {
  launcher: LauncherSettings;
  minecraft: MinecraftSettings;
  chaosSmp: ChaosSmpSettings;
}

export interface MinecraftVersionItem {
  id: string;
  category: VersionCategory;
  releaseTime: string;
  recommendedJava: 8 | 17 | 21 | 25;
}
