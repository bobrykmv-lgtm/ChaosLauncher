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

interface PreparedVersionInfo {
  version_id: string;
  main_class: string;
  client_jar_path: string;
}

interface JavaRuntimeEntry {
  major_version: number;
  executable_path: string;
  label?: string;
}

export interface LauncherAccount {
  id: string;
  username: string;
  passwordHash?: string;
  skinUrl: string;
  modelType: SkinModelType;
}

const SETTINGS_STORAGE_KEY = 'chaoslauncher_settings_v1';
const ACCOUNTS_STORAGE_KEY = 'chaoslauncher_accounts_v1';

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
  gameDir: '',
  modsEnabled: true,
  afterLaunchAction: 'hide',
};

const DEFAULT_ACCOUNTS: LauncherAccount[] = [
  {
    id: 'acc-infernus',
    username: 'Infernus',
    skinUrl: 'https://minotar.net/skin/Infernus',
    modelType: 'classic',
  },
];

async function hashPasswordFallback(password: string): Promise<string> {
  const enc = new TextEncoder();
  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const saltHex = Array.from(saltBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(`${saltHex}:${password}`));
  const hashHex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${saltHex}$${hashHex}`;
}

async function verifyPasswordFallback(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 2) return false;
  const [saltHex, expectedHex] = parts;
  const enc = new TextEncoder();
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(`${saltHex}:${password}`));
  const actualHex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  if (actualHex.length !== expectedHex.length) return false;
  let diff = 0;
  for (let i = 0; i < actualHex.length; i += 1) {
    diff |= actualHex.charCodeAt(i) ^ expectedHex.charCodeAt(i);
  }
  return diff === 0;
}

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
  const [settings, setSettings] = useState<LauncherSettings>(() => {
    try {
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (raw) {
        return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<LauncherSettings>) };
      }
    } catch {
      // ігноруємо помилку localStorage
    }
    return DEFAULT_SETTINGS;
  });
  const [draftSettings, setDraftSettings] = useState<LauncherSettings>(settings);
  const [settingsNotice, setSettingsNotice] = useState<string | null>(null);
  const [downloadingJavaMajor, setDownloadingJavaMajor] = useState<number | null>(null);

  const [accounts, setAccounts] = useState<LauncherAccount[]>(() => {
    try {
      const raw = localStorage.getItem(ACCOUNTS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { accounts?: LauncherAccount[] };
        if (Array.isArray(parsed.accounts) && parsed.accounts.length > 0) {
          return parsed.accounts;
        }
      }
    } catch {
      // ігноруємо помилку localStorage
    }
    return DEFAULT_ACCOUNTS;
  });

  const [activeAccountId, setActiveAccountId] = useState<string>(() => {
    try {
      const raw = localStorage.getItem(ACCOUNTS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { activeAccountId?: string; accounts?: LauncherAccount[] };
        if (parsed.activeAccountId && parsed.accounts?.some((a) => a.id === parsed.activeAccountId)) {
          return parsed.activeAccountId;
        }
      }
    } catch {
      // ігноруємо помилку localStorage
    }
    return DEFAULT_ACCOUNTS[0].id;
  });

  const [newNick, setNewNick] = useState<string>('');
  const [newPassword, setNewPassword] = useState<string>('');
  const [unlockTargetAccount, setUnlockTargetAccount] = useState<LauncherAccount | null>(null);
  const [unlockPasswordInput, setUnlockPasswordInput] = useState<string>('');
  const [accountNotice, setAccountNotice] = useState<string | null>(null);

  const activeAccount =
    accounts.find((acc) => acc.id === activeAccountId) ?? accounts[0] ?? DEFAULT_ACCOUNTS[0];
  const username = activeAccount.username;
  const skinUrl = activeAccount.skinUrl;
  const modelType = activeAccount.modelType;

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
    try {
      localStorage.setItem(
        ACCOUNTS_STORAGE_KEY,
        JSON.stringify({ accounts, activeAccountId: activeAccount.id })
      );
    } catch {
      // ігноруємо помилку localStorage
    }
  }, [accounts, activeAccount.id]);

  useEffect(() => {
    fetchAllReleaseMinecraftVersions(false).then((allVersions) => {
      setVersions(allVersions);
    });

    invoke<string>('get_default_game_dir')
      .then((defaultDir) => {
        if (defaultDir) {
          setSettings((prev) => {
            if (prev.gameDir) return prev;
            const updated = { ...prev, gameDir: defaultDir };
            setDraftSettings(updated);
            return updated;
          });
        }
      })
      .catch(() => {});

    invoke<LauncherSettings | null>('load_launcher_settings')
      .then((loaded) => {
        if (loaded && typeof loaded === 'object') {
          const merged = { ...DEFAULT_SETTINGS, ...loaded };
          setSettings(merged);
          setDraftSettings(merged);
          localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(merged));
        }
      })
      .catch(() => {});

    invoke<{ accounts?: LauncherAccount[]; activeAccountId?: string } | null>('load_launcher_accounts')
      .then((loadedAccounts) => {
        if (
          loadedAccounts &&
          Array.isArray(loadedAccounts.accounts) &&
          loadedAccounts.accounts.length > 0
        ) {
          setAccounts(loadedAccounts.accounts);
          if (
            loadedAccounts.activeAccountId &&
            loadedAccounts.accounts.some((a) => a.id === loadedAccounts.activeAccountId)
          ) {
            setActiveAccountId(loadedAccounts.activeAccountId);
          }
        }
      })
      .catch(() => {});

    invoke<JavaRuntimeEntry[]>('get_java_runtimes')
      .then((runtimes) => {
        if (Array.isArray(runtimes) && runtimes.length > 0) {
          const paths = runtimes.map((r) => r.executable_path).filter(Boolean);
          setAvailableJava(Array.from(new Set([...paths, ...JAVA_PRESETS])));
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

  const persistAccountsState = async (nextAccounts: LauncherAccount[], nextActiveId: string) => {
    setAccounts(nextAccounts);
    setActiveAccountId(nextActiveId);
    try {
      localStorage.setItem(
        ACCOUNTS_STORAGE_KEY,
        JSON.stringify({ accounts: nextAccounts, activeAccountId: nextActiveId })
      );
    } catch {
      // Фолбек
    }
    try {
      await invoke('save_launcher_accounts', {
        payload: { accounts: nextAccounts, activeAccountId: nextActiveId },
      });
    } catch {
      // Фолбек
    }
  };

  const handleAddAccount = async () => {
    const trimmedNick = newNick.trim();
    if (!trimmedNick) {
      setAccountNotice('Введіть нік акаунта');
      soundEngine.play('error');
      return;
    }

    let passwordHash: string | undefined;
    if (newPassword.length > 0) {
      try {
        passwordHash = await invoke<string>('hash_account_password', { password: newPassword });
      } catch {
        passwordHash = await hashPasswordFallback(newPassword);
      }
    }

    const created: LauncherAccount = {
      id: `acc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      username: trimmedNick,
      passwordHash,
      skinUrl: `https://minotar.net/skin/${encodeURIComponent(trimmedNick)}`,
      modelType: 'classic',
    };

    const nextAccounts = [...accounts, created];
    await persistAccountsState(nextAccounts, created.id);
    setNewNick('');
    setNewPassword('');
    setUnlockTargetAccount(null);
    setUnlockPasswordInput('');
    soundEngine.play('confirm');
    setAccountNotice(`Додано та обрано акаунт: ${trimmedNick}`);
  };

  const handleSelectAccount = (target: LauncherAccount) => {
    if (target.id === activeAccount.id) return;
    if (target.passwordHash) {
      setUnlockTargetAccount(target);
      setUnlockPasswordInput('');
      setAccountNotice(`Введіть пароль для акаунта ${target.username}`);
      return;
    }
    setUnlockTargetAccount(null);
    setUnlockPasswordInput('');
    void persistAccountsState(accounts, target.id);
    soundEngine.play('confirm');
    setAccountNotice(`Активний акаунт: ${target.username}`);
  };

  const handleConfirmAccountPassword = async () => {
    if (!unlockTargetAccount || !unlockTargetAccount.passwordHash) return;
    let valid = false;
    try {
      valid = await invoke<boolean>('verify_account_password', {
        password: unlockPasswordInput,
        passwordHash: unlockTargetAccount.passwordHash,
        password_hash: unlockTargetAccount.passwordHash,
      });
    } catch {
      valid = await verifyPasswordFallback(
        unlockPasswordInput,
        unlockTargetAccount.passwordHash
      );
    }

    if (!valid) {
      soundEngine.play('error');
      setAccountNotice('Невірний пароль для обраного акаунта');
      return;
    }

    const targetId = unlockTargetAccount.id;
    const targetNick = unlockTargetAccount.username;
    setUnlockTargetAccount(null);
    setUnlockPasswordInput('');
    await persistAccountsState(accounts, targetId);
    soundEngine.play('confirm');
    setAccountNotice(`Увійшли в акаунт: ${targetNick}`);
  };

  const handleRemoveAccount = async (accId: string) => {
    if (accounts.length <= 1) {
      setAccountNotice('Має залишатися хоча б один акаунт');
      soundEngine.play('error');
      return;
    }
    const filtered = accounts.filter((a) => a.id !== accId);
    const nextActiveId = activeAccount.id === accId ? filtered[0].id : activeAccount.id;
    if (unlockTargetAccount?.id === accId) {
      setUnlockTargetAccount(null);
      setUnlockPasswordInput('');
    }
    await persistAccountsState(filtered, nextActiveId);
    soundEngine.play('tab');
    setAccountNotice('Акаунт видалено');
  };

  const updateActiveAccountSkin = (nextSkinUrl: string, nextModelType: SkinModelType) => {
    const nextAccounts = accounts.map((acc) =>
      acc.id === activeAccount.id
        ? { ...acc, skinUrl: nextSkinUrl, modelType: nextModelType }
        : acc
    );
    void persistAccountsState(nextAccounts, activeAccount.id);
  };

  const navigateTo = (next: ActiveRoute) => {
    soundEngine.play('tab');
    setSettingsNotice(null);
    if (next === 'settings') {
      setDraftSettings(settings);
    }
    setRoute(next);
  };

  const resolveJavaExecutableForLaunch = async (): Promise<string> => {
    const current = settings.javaPath.trim();
    if (current && !current.startsWith('Java ')) {
      return current;
    }

    const runtimes = await invoke<JavaRuntimeEntry[]>('get_java_runtimes');
    if (Array.isArray(runtimes) && runtimes.length > 0) {
      const majorMatch = current.match(/\b(21|17|8)\b/);
      if (majorMatch) {
        const desiredMajor = Number(majorMatch[1]);
        const found = runtimes.find((r) => r.major_version === desiredMajor);
        if (found?.executable_path) return found.executable_path;
      }
      if (runtimes[0]?.executable_path) {
        return runtimes[0].executable_path;
      }
    }

    const majorMatch = current.match(/\b(21|17|8)\b/);
    const majorToInstall = majorMatch ? Number(majorMatch[1]) : 21;
    const installed = await invoke<JavaRuntimeEntry>('install_or_select_java', {
      majorVersion: majorToInstall,
      major_version: majorToInstall,
    });
    return installed.executable_path;
  };

  const handleLaunchMinecraft = async (overrideVersion?: string, serverAddress?: string) => {
    setLaunchError(undefined);
    setLaunchState('downloading');
    setProgressVisible(true);
    setProgressStage(t.launchStates.downloading);
    setProgressPercent(20);

    try {
      const targetVersion = overrideVersion ?? settings.minecraftVersion;
      const customGameDir = settings.gameDir.trim() ? settings.gameDir.trim() : null;
      const resolvedGameDir =
        customGameDir ?? (await invoke<string>('get_default_game_dir'));

      const prepared = await invoke<PreparedVersionInfo>('prepare_minecraft_version', {
        versionId: targetVersion,
        version_id: targetVersion,
        customGameDir,
        custom_game_dir: customGameDir,
      });

      setProgressPercent(55);
      setLaunchState('preparing');
      setProgressStage(t.launchStates.preparing);

      const javaExecutable = await resolveJavaExecutableForLaunch();
      const targetServer = serverAddress ?? selectedServer.address ?? null;

      const launchOptions = {
        java_executable: javaExecutable,
        game_dir: resolvedGameDir,
        client_jar_path: prepared.client_jar_path,
        main_class: prepared.main_class || 'net.minecraft.client.main.Main',
        player_name: username,
        version_id: prepared.version_id || targetVersion,
        allocated_ram_mb: settings.ramMb,
        width: settings.resolutionWidth,
        height: settings.resolutionHeight,
        fullscreen: settings.fullscreen,
        jvm_args: settings.jvmArgs,
        game_args: '',
        quick_play_server: targetServer,
      };

      setProgressPercent(85);
      await invoke('launch_minecraft', { options: launchOptions });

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
      await invoke('open_latest_log', {
        customGameDir: settings.gameDir || null,
        custom_game_dir: settings.gameDir || null,
      });
    } catch {
      // Фолбек
    }
  };

  const persistSettings = async (nextSettings: LauncherSettings) => {
    setSettings(nextSettings);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(nextSettings));
    } catch {
      // Фолбек
    }
    try {
      await invoke('save_launcher_settings', { settings: nextSettings });
    } catch {
      // Фолбек
    }
  };

  const handleSaveSettings = async (nextDraft?: LauncherSettings) => {
    const target = nextDraft ?? draftSettings;
    await persistSettings(target);
    soundEngine.play('confirm');
    setSettingsNotice('Налаштування збережено');
  };

  const handleDownloadJava = async (majorVersion: number) => {
    setDownloadingJavaMajor(majorVersion);
    setSettingsNotice(`Завантаження Java ${majorVersion}...`);
    try {
      const entry = await invoke<JavaRuntimeEntry>('install_or_select_java', {
        majorVersion,
        major_version: majorVersion,
      });
      const installedPath = entry.executable_path;
      setAvailableJava((prev) => Array.from(new Set([installedPath, ...prev])));
      const updated = { ...draftSettings, javaPath: installedPath };
      setDraftSettings(updated);
      await persistSettings(updated);
      soundEngine.play('success');
      setSettingsNotice(`Java ${majorVersion} встановлено: ${installedPath}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      soundEngine.play('error');
      setSettingsNotice(`Помилка завантаження Java: ${msg}`);
    } finally {
      setDownloadingJavaMajor(null);
    }
  };

  const handleInstallCatalogItem = async (item: CatalogItem) => {
    setInstallingId(item.id);
    setDownloadStatus(null);
    try {
      const browserMsg = await downloadDirectFromModrinth(item);
      setInstalledIds((prev) => ({ ...prev, [item.id]: true }));
      setDownloadStatus(browserMsg);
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
    updateActiveAccountSkin(objectUrl, modelType);
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <div
        style={{
          display: 'flex',
          gap: 8,
          padding: '10px 22px 0',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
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

        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          {accounts.map((acc) => {
            const isActive = acc.id === activeAccount.id;
            return (
              <div key={acc.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <button
                  type="button"
                  className="chaos-btn"
                  style={{
                    borderColor: isActive ? 'var(--border-accent)' : undefined,
                    background: isActive ? 'rgba(255, 107, 53, 0.18)' : undefined,
                  }}
                  onClick={() => handleSelectAccount(acc)}
                >
                  {acc.username} {acc.passwordHash ? '🔒' : ''}
                </button>
                {accounts.length > 1 && (
                  <button
                    type="button"
                    className="chaos-btn"
                    title="Видалити акаунт"
                    onClick={() => {
                      void handleRemoveAccount(acc.id);
                    }}
                  >
                    ✕
                  </button>
                )}
              </div>
            );
          })}
          <input
            type="text"
            className="chaos-input"
            placeholder="Новий нік"
            value={newNick}
            onChange={(e) => setNewNick(e.target.value)}
            style={{ width: 120 }}
          />
          <input
            type="password"
            className="chaos-input"
            placeholder="Пароль (опц.)"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            style={{ width: 130 }}
          />
          <button
            type="button"
            className="chaos-btn"
            onClick={() => {
              void handleAddAccount();
            }}
          >
            + Акаунт
          </button>
        </div>
      </div>

      {unlockTargetAccount && (
        <div
          className="chaos-panel"
          style={{
            margin: '8px 22px 0',
            padding: '10px 16px',
            display: 'flex',
            gap: 8,
            alignItems: 'center',
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontSize: 13 }}>
            Пароль для акаунта <strong>{unlockTargetAccount.username}</strong>:
          </span>
          <input
            type="password"
            className="chaos-input"
            placeholder="Введіть пароль"
            value={unlockPasswordInput}
            onChange={(e) => setUnlockPasswordInput(e.target.value)}
          />
          <button
            type="button"
            className="chaos-btn"
            onClick={() => {
              void handleConfirmAccountPassword();
            }}
          >
            Увійти
          </button>
          <button
            type="button"
            className="chaos-btn"
            onClick={() => {
              setUnlockTargetAccount(null);
              setUnlockPasswordInput('');
            }}
          >
            Скасувати
          </button>
        </div>
      )}

      {accountNotice && (
        <div style={{ padding: '4px 22px 0', fontSize: 12, color: 'var(--accent-secondary)' }}>
          {accountNotice}
        </div>
      )}

      {route === 'home' && (
        <HomeView
          lang={settings.lang}
          username={username}
          avatarUrl={`https://minotar.net/avatar/${encodeURIComponent(username)}/64`}
          versions={versions}
          selectedVersion={settings.minecraftVersion}
          onSelectVersion={(v) => {
            const next = { ...settings, minecraftVersion: v };
            void persistSettings(next);
          }}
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
            if (url) updateActiveAccountSkin(url, modelType);
          }}
          onUploadSkinFile={handleUploadSkinFile}
          onChangeModelType={(m) => updateActiveAccountSkin(skinUrl, m)}
          onBack={() => navigateTo('home')}
        />
      )}

      {route === 'settings' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div
            className="chaos-panel"
            style={{
              margin: '10px 22px 0',
              padding: '10px 16px',
              display: 'flex',
              gap: 10,
              alignItems: 'center',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="chaos-btn"
                disabled={downloadingJavaMajor !== null}
                onClick={() => handleDownloadJava(21)}
              >
                {downloadingJavaMajor === 21 ? 'Завантаження Java 21...' : 'Скачати Java 21'}
              </button>
              <button
                type="button"
                className="chaos-btn"
                disabled={downloadingJavaMajor !== null}
                onClick={() => handleDownloadJava(17)}
              >
                {downloadingJavaMajor === 17 ? 'Завантаження Java 17...' : 'Скачати Java 17'}
              </button>
              <button
                type="button"
                className="chaos-btn"
                disabled={downloadingJavaMajor !== null}
                onClick={() => handleDownloadJava(8)}
              >
                {downloadingJavaMajor === 8 ? 'Завантаження Java 8...' : 'Скачати Java 8'}
              </button>
              <button
                type="button"
                className="chaos-btn"
                style={{
                  borderColor: 'var(--border-accent)',
                  background: 'rgba(255, 107, 53, 0.18)',
                }}
                onClick={() => handleSaveSettings()}
              >
                Зберегти налаштування
              </button>
            </div>

            {settingsNotice && (
              <span style={{ fontSize: 12, color: 'var(--accent-secondary)' }}>
                {settingsNotice}
              </span>
            )}
          </div>

          <ChaosSettingsView
            settings={draftSettings}
            availableJava={availableJava}
            availableVersions={versions}
            onChange={(next) => {
              setDraftSettings(next);
              setSettingsNotice(null);
            }}
            onSave={() => {
              void handleSaveSettings();
              setRoute('home');
            }}
            onBack={() => navigateTo('home')}
          />
        </div>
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
