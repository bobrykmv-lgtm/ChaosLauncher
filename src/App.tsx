import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import './styles/chaos-theme.css';
import { TRANSLATIONS } from './i18n/translations';
import { soundEngine } from './utils/soundEngine';
import { HomeView, LaunchState } from './components/HomeView';
import { ChaosSettingsView, LauncherSettings } from './components/ChaosSettingsView';
import { CatalogItem, DownloadsView } from './components/DownloadsView';
import { SkinModelType, WardrobeView } from './components/WardrobeView';
import { LaunchProgressModal } from './components/LaunchProgressModal';
import { DEFAULT_DESIRED_SERVERS, DesiredServerItem } from './components/DesiredServersList';
import {
  FALLBACK_MC_VERSIONS,
  fetchAllReleaseMinecraftVersions,
  JAVA_PRESETS,
} from './services/mcVersions';
import { FULL_CATALOG_ITEMS } from './data/catalogItems';

type ActiveRoute = 'home' | 'downloads' | 'wardrobe' | 'settings';

interface LaunchProgressPayload {
  stage?: string;
  percent?: number;
  error?: string | null;
}

const DEFAULT_SETTINGS: LauncherSettings = {
  lang: 'uk',
  soundEnabled: true,
  soundVolume: 0.35,
  ramMb: 4096,
  javaPath: 'Java 21 (Temurin)',
  minecraftVersion: '1.21.11',
  resolutionWidth: 1280,
  resolutionHeight: 720,
  fullscreen: false,
  jvmArgs: '-XX:+UseG1GC -XX:+ParallelRefProcEnabled',
  gameDir: '.chaoslauncher/instances/default',
  modsEnabled: true,
  afterLaunchAction: 'hide',
};

async function downloadDirectFromModrinth(item: CatalogItem): Promise<string> {
  const res = await fetch(
    `https://api.modrinth.com/v2/project/${encodeURIComponent(item.id)}/version`
  );
  if (!res.ok) {
    throw new Error(`Не вдалося отримати версії для ${item.title}`);
  }
  const versions = (await res.json()) as Array<{
    files?: Array<{ url: string; filename: string; primary?: boolean }>;
  }>;
  const ver = versions[0];
  const file = ver?.files?.find((f) => f.primary) ?? ver?.files?.[0];
  if (!file?.url) {
    throw new Error(`Файл не знайдено для ${item.title}`);
  }

  const fileRes = await fetch(file.url);
  if (!fileRes.ok) {
    throw new Error(`Помилка скачування ${file.filename}`);
  }
  const blob = await fileRes.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = file.filename || `${item.id}.jar`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);

  return `Скачано ${file.filename}`;
}

export default function App() {
  const [route, setRoute] = useState<ActiveRoute>('home');
  const [settings, setSettings] = useState<LauncherSettings>(DEFAULT_SETTINGS);
  const [draftSettings, setDraftSettings] = useState<LauncherSettings>(DEFAULT_SETTINGS);

  const [username] = useState<string>('Infernus');
  const [skinUrl, setSkinUrl] = useState<string>('https://minotar.net/skin/Infernus');
  const [modelType, setModelType] = useState<SkinModelType>('classic');

  const [versions, setVersions] = useState<string[]>(FALLBACK_MC_VERSIONS);
  const [availableJava, setAvailableJava] = useState<string[]>(JAVA_PRESETS);
  const [selectedServer, setSelectedServer] = useState<DesiredServerItem>(DEFAULT_DESIRED_SERVERS[0]);

  const [launchState, setLaunchState] = useState<LaunchState>('ready');
  const [launchError, setLaunchError] = useState<string | undefined>(undefined);
  const [progressVisible, setProgressVisible] = useState<boolean>(false);
  const [progressStage, setProgressStage] = useState<string>('');
  const [progressPercent, setProgressPercent] = useState<number>(0);

  const [installingId, setInstallingId] = useState<string | null>(null);
  const [installedIds, setInstalledIds] = useState<Record<string, boolean>>({});
  const [downloadStatus, setDownloadStatus] = useState<string | null>(null);

  const t = TRANSLATIONS[settings.lang];

  useEffect(() => {
    soundEngine.configure(settings.soundEnabled, settings.soundVolume);
  }, [settings.soundEnabled, settings.soundVolume]);

  useEffect(() => {
    fetchAllReleaseMinecraftVersions(false).then((allVersions) => {
      setVersions(allVersions);
    });

    invoke<string[]>('detect_java_runtimes')
      .then((detected) => {
        if (Array.isArray(detected) && detected.length > 0) {
          const merged = Array.from(new Set([...detected, ...JAVA_PRESETS]));
          setAvailableJava(merged);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    listen<LaunchProgressPayload>('launch-progress', (event) => {
      const payload = event.payload;
      if (typeof payload.stage === 'string') setProgressStage(payload.stage);
      if (typeof payload.percent === 'number') setProgressPercent(payload.percent);
      if (payload.error) {
        setLaunchState('error');
        setLaunchError(payload.error);
        soundEngine.play('error');
      }
    })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});

    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  const navigateTo = (next: ActiveRoute) => {
    soundEngine.play('tab');
    if (next === 'settings') {
      setDraftSettings(settings);
    }
    setRoute(next);
  };

  const handleLaunchMinecraft = async (overrideVersion?: string, serverAddress?: string) => {
    setLaunchError(undefined);
    setLaunchState('downloading');
    setProgressVisible(true);
    setProgressStage(t.launchStates.downloading);
    setProgressPercent(25);

    const launchData = {
      version: overrideVersion ?? settings.minecraftVersion,
      ramMb: settings.ramMb,
      javaPath: settings.javaPath,
      jvmArgs: settings.jvmArgs,
      gameDir: settings.gameDir,
      resolutionWidth: settings.resolutionWidth,
      resolutionHeight: settings.resolutionHeight,
      fullscreen: settings.fullscreen,
      serverAddress: serverAddress ?? selectedServer.address,
      username,
    };

    try {
      setProgressPercent(65);
      setLaunchState('preparing');
      setProgressStage(t.launchStates.preparing);

      try {
        await invoke('launch_minecraft', { payload: launchData });
      } catch (firstErr) {
        const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
        if (msg.includes('missing required key options')) {
          await invoke('launch_minecraft', { options: launchData });
        } else {
          throw firstErr;
        }
      }

      setProgressPercent(100);
      setLaunchState('running');
      soundEngine.play('success');
      setTimeout(() => setProgressVisible(false), 700);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setLaunchState('error');
      setLaunchError(msg);
      setProgressVisible(true);
      soundEngine.play('error');
    }
  };

  const handleOpenLog = async () => {
    try {
      await invoke('open_latest_log', { gameDir: settings.gameDir });
    } catch {
      // Фолбек
    }
  };

  const handleSaveSettings = async () => {
    setSettings(draftSettings);
    try {
      await invoke('save_launcher_settings', { settings: draftSettings });
    } catch {
      // Фолбек
    }
    setRoute('home');
  };

  const handleInstallCatalogItem = async (item: CatalogItem) => {
    setInstallingId(item.id);
    setDownloadStatus(null);
    try {
      try {
        const resMsg = await invoke<string>('install_catalog_item', {
          item,
          gameDir: settings.gameDir,
        });
        setInstalledIds((prev) => ({ ...prev, [item.id]: true }));
        setDownloadStatus(resMsg || `Встановлено: ${item.title}`);
      } catch {
        const browserMsg = await downloadDirectFromModrinth(item);
        setInstalledIds((prev) => ({ ...prev, [item.id]: true }));
        setDownloadStatus(browserMsg);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setDownloadStatus(msg);
      throw err;
    } finally {
      setInstallingId(null);
    }
  };

  const handleUploadSkinFile = (file: File) => {
    const objectUrl = URL.createObjectURL(file);
    setSkinUrl(objectUrl);
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <div
        style={{
          display: 'flex',
          gap: 8,
          padding: '10px 22px 0',
          flexWrap: 'wrap',
        }}
      >
        {(
          [
            { id: 'home', label: t.navHome },
            { id: 'downloads', label: t.navDownloads },
            { id: 'wardrobe', label: t.navWardrobe },
            { id: 'settings', label: t.navSettings },
          ] as const
        ).map((nav) => (
          <button
            key={nav.id}
            type="button"
            className="chaos-btn"
            style={{
              borderColor: route === nav.id ? 'var(--border-accent)' : undefined,
              background: route === nav.id ? 'rgba(255, 107, 53, 0.18)' : undefined,
            }}
            onClick={() => navigateTo(nav.id)}
          >
            {nav.label}
          </button>
        ))}
      </div>

      {route === 'home' && (
        <HomeView
          lang={settings.lang}
          username={username}
          avatarUrl={`https://minotar.net/avatar/${encodeURIComponent(username)}/64`}
          versions={versions}
          selectedVersion={settings.minecraftVersion}
          onSelectVersion={(v) => setSettings((prev) => ({ ...prev, minecraftVersion: v }))}
          javaInfo={settings.javaPath}
          launchState={launchState}
          launchError={launchError}
          onLaunch={() => handleLaunchMinecraft()}
          onOpenSettings={() => navigateTo('settings')}
          onOpenLog={handleOpenLog}
          selectedServerId={selectedServer.id}
          onSelectServer={(srv) => setSelectedServer(srv)}
        />
      )}

      {route === 'downloads' && (
        <DownloadsView
          lang={settings.lang}
          items={FULL_CATALOG_ITEMS}
          installingId={installingId}
          installedIds={installedIds}
          statusMessage={downloadStatus}
          onInstallItem={handleInstallCatalogItem}
          onBack={() => navigateTo('home')}
        />
      )}

      {route === 'wardrobe' && (
        <WardrobeView
          lang={settings.lang}
          username={username}
          skinUrl={skinUrl}
          modelType={modelType}
          onChangeSkinUrl={(url) => {
            if (url) setSkinUrl(url);
          }}
          onUploadSkinFile={handleUploadSkinFile}
          onChangeModelType={(m) => setModelType(m)}
          onBack={() => navigateTo('home')}
        />
      )}

      {route === 'settings' && (
        <ChaosSettingsView
          settings={draftSettings}
          availableJava={availableJava}
          availableVersions={versions}
          onChange={setDraftSettings}
          onSave={handleSaveSettings}
          onBack={() => navigateTo('home')}
        />
      )}

      <LaunchProgressModal
        lang={settings.lang}
        visible={progressVisible}
        stageText={progressStage}
        progressPercent={progressPercent}
        errorMessage={launchState === 'error' ? launchError : null}
        onOpenLog={handleOpenLog}
        onClose={() => setProgressVisible(false)}
      />
    </div>
  );
}
