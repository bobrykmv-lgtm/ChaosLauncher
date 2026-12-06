import { invoke } from "@tauri-apps/api/core";
import type { VersionCategory } from "../types/launcher";

export interface ManifestVersionDto {
  id: string;
  version_type: string;
  url: string;
  release_time: string;
  java_version?: {
    major_version: number;
  } | null;
}

export interface PreparedVersionDto {
  id: string;
  main_class: string;
  client_jar_path: string;
  recommended_java: number;
  downloaded_now: boolean;
}

export interface RepairReportDto {
  version_id: string;
  repaired_client_jar: boolean;
  server_list_updated: boolean;
  created_directories: string[];
  client_jar_path: string;
  recommended_java: number;
}

export interface JavaRuntimeDto {
  major_version: 8 | 17 | 21 | 25 | number;
  version_string: string;
  executable_path: string;
  installed: boolean;
}

export interface LaunchOptionsDto {
  java_executable: string;
  game_dir: string;
  client_jar_path: string;
  main_class: string;
  player_name: string;
  version_id: string;
  allocated_ram_mb: number;
  width: number;
  height: number;
  fullscreen: boolean;
  jvm_args: string;
  game_args: string;
  quick_play_server?: string | null;
}

export interface LaunchResultDto {
  pid: number;
  version_id: string;
  java_executable: string;
}

export function mapVersionCategory(rawType: string): VersionCategory {
  if (rawType === "release") return "release";
  if (rawType === "snapshot") return "snapshot";
  return "old";
}

export async function getDefaultGameDir(): Promise<string> {
  return invoke<string>("get_default_game_dir");
}

export async function syncChaosSmpServer(customGameDir?: string): Promise<boolean> {
  return invoke<boolean>("sync_chaossmp_server", {
    customGameDir: customGameDir ?? null,
  });
}

export async function getMinecraftVersions(): Promise<ManifestVersionDto[]> {
  return invoke<ManifestVersionDto[]>("get_minecraft_versions");
}

export async function prepareMinecraftVersion(
  versionId: string,
  customGameDir?: string
): Promise<PreparedVersionDto> {
  return invoke<PreparedVersionDto>("prepare_minecraft_version", {
    versionId,
    customGameDir: customGameDir ?? null,
  });
}

export async function repairMinecraft(
  versionId: string,
  autoAddChaosSmp: boolean,
  customGameDir?: string
): Promise<RepairReportDto> {
  return invoke<RepairReportDto>("repair_minecraft", {
    versionId,
    autoAddChaosSmp,
    customGameDir: customGameDir ?? null,
  });
}

export async function getJavaRuntimes(): Promise<JavaRuntimeDto[]> {
  return invoke<JavaRuntimeDto[]>("get_java_runtimes");
}

export async function installOrSelectJava(majorVersion: number): Promise<JavaRuntimeDto> {
  return invoke<JavaRuntimeDto>("install_or_select_java", {
    majorVersion,
  });
}

export async function launchMinecraft(options: LaunchOptionsDto): Promise<LaunchResultDto> {
  return invoke<LaunchResultDto>("launch_minecraft", {
    options,
  });
}
