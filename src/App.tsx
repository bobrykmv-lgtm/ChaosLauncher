import React, { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import './styles/chaos-theme.css';
import { AppLang, TRANSLATIONS } from './i18n/translations';
import { soundEngine } from './utils/soundEngine';
import { HomeView, LaunchState } from './components/HomeView';
import { ChaosSettingsView, LauncherSettings } from './components/ChaosSettingsView';
import { CatalogItem, DownloadsView } from './components/DownloadsView';
import { SkinModelType, WardrobeView } from './components/WardrobeView';
import { LaunchProgressModal } from './components/LaunchProgressModal';
import { DEFAULT_DESIRED_SERVERS, DesiredServerItem } from './components/DesiredServersList';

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

const DEFAULT_CATALOG: CatalogItem[] = [
  {
    id: 'sodium',
    category: 'mods',
    title: 'Sodium',
    description: 'Modern rendering engine optimization for Minecraft.',
    imageUrl: 'https://cdn.modrinth.com/data/AANobbMI/icon.png',
    mcVersion: '1.21.11',
    compatibility: 'Fabric / NeoForge',
    author: 'jellysquid3',
    loader: 'Fabric',
  },
  {
    id: 'faithless',
    category: 'resourcepacks',
    title: 'Faithless Pack',
    description: 'Crisp medieval-inspired textures.',
    imageUrl: 'https://cdn.modrinth.com/data/x1hYzC26/icon.png',
    mcVersion: '1.21.11',
    compatibility: '1.20 - 1.21.11',
    resolution: '16x',
  },
  {
    id: 'complementary',
    category: 'shaders',
    title: 'Complementary Shaders',
    description: 'Balanced lighting, water reflections, and shadows.',
    imageUrl: 'https://cdn.modrinth.com/data/XRFeHIAB/icon.png',
    mcVersion: '1.21.11',
    compatibility: 'Iris / OptiFine',
    requirements: 'GPU with Shader Model 5.0+',
  },
  {
    id: 'chaos-anarchy-pack',
    category: 'modpacks',
    title: 'ChaosSMP Performance Pack',
    description: 'FPS and stability profile tuned for ChaosSMP.',
    imageUrl: 'https://cdn.modrinth.com/data/AANobbMI/icon.png',
    mcVersion: '1.21.11',
    compatibility: 'Fabric',
    modsList: ['Sodium', 'Lithium', 'FerriteCore', 'Simple Voice Chat'],
  },
];

export default function App() {
  const [route, setRoute] = useState<ActiveRoute>('home');
  const [settings, setSettings] = useState<LauncherSettings>(DEFAULT_SETTINGS);
  const [draftSettings, setDraftSettings] = useState<LauncherSettings>(DEFAULT_SETTINGS);

  const [username] = useState<string>('Infernus');
  const [skinUrl, setSkinUrl] = useState<string>('https://minotar.net/skin/Infernus');
  const [modelType, setModelType] = useState<SkinModelType>('classic');

  const [versions] = useState<string[]>(['1.21.11', '1.21.4', '1.20.4', '1.16.5']);
  const [availableJava] = useState<string[]>(['Java 21 (Temurin)', 'Java 17 (LTS)', 'Java 8']);
  const [selectedServer, setSelectedServer] = useState<DesiredServerItem>(DEFAULT_DESIRED_SERVERS[0]);

  const [launchState, setLaunchState] = useState<LaunchState>('ready');
  const [launchError, setLaunchError] = useState<string | undefined>(undefined);
  const [progressVisible, setProgressVisible] = useState<boolean>(false);
  const [progressStage, setProgressStage] = useState<string>('');
  const [progressPercent, setProgressPercent] = useState<number>(0);

  const [catalog] = useState<CatalogItem[]>(DEFAULT_CATALOG);
  const [installingId, setInstallingId] = useState<string | null>(null);

  const t = TRANSLATIONS[settings.lang];

  useEffect(() => {
    soundEngine.configure(settings.soundEnabled, settings.soundVolume);
  }, [settings.soundEnabled, settings.soundVolume]);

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

    try {
      setProgressPercent(65);
      setLaunchState('preparing');
      setProgressStage(t.launchStates.preparing);

      await invoke('launch_minecraft', {
        payload: {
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
        },
      });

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
      await invoke('open_latest_log');
    } catch {
      // Фолбек, якщо команда ще не додана в src-tauri
    }
  };

  const handleSaveSettings = async () => {
    setSettings(draftSettings);
    try {
      await invoke('save_launcher_settings', { settings: draftSettings });
    } catch {
      // Фолбек локального стану
    }
    setRoute('home');
  };

  const handleInstallCatalogItem = async (item: CatalogItem) => {
    setInstallingId(item.id);
    try {
      await invoke('install_catalog_item', {
        item,
        gameDir: settings.gameDir,
      });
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
      {/* Компактна верхня навігація між розділами */}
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
          items={catalog}
          installingId={installingId}
          onInstallItem={handleInstallCatalogItem}
          onLaunchModpackProfile={(pack) => handleLaunchMinecraft(pack.mcVersion)}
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
