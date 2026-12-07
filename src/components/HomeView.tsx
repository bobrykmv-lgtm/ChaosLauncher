import React from 'react';
import { AppLang, TRANSLATIONS } from '../i18n/translations';
import { soundEngine } from '../utils/soundEngine';
import { DesiredServerItem, DesiredServersList } from './DesiredServersList';

export type LaunchState = 'ready' | 'downloading' | 'preparing' | 'running' | 'error';

export interface HomeViewProps {
  lang: AppLang;
  username: string;
  avatarUrl?: string;
  versions: string[];
  selectedVersion: string;
  onSelectVersion: (v: string) => void;
  javaInfo: string;
  launchState: LaunchState;
  launchError?: string;
  onLaunch: () => void;
  onOpenSettings: () => void;
  onOpenLog?: () => void;
  onSelectServer?: (server: DesiredServerItem) => void;
  selectedServerId?: string;
  newsItems?: Array<{ id: string; title: string; date: string }>;
  centerPreviewSlot?: React.ReactNode;
}

export const HomeView: React.FC<HomeViewProps> = ({
  lang,
  username,
  avatarUrl,
  versions,
  selectedVersion,
  onSelectVersion,
  javaInfo,
  launchState,
  launchError,
  onLaunch,
  onOpenSettings,
  onOpenLog,
  onSelectServer,
  selectedServerId = 'chaossmp',
  newsItems = [
    { id: '1', title: 'ChaosSMP: стабильный TPS и обновление прав', date: '07.12.2026' },
    { id: '2', title: 'Обновление интерфейса ChaosLauncher и каталогов', date: '07.12.2026' },
  ],
  centerPreviewSlot,
}) => {
  const t = TRANSLATIONS[lang];

  return (
    <div className="chaos-shell chaos-fade-in">
      {/* Верхняя панель: логотип, профиль, язык, настройки */}
      <header
        className="chaos-panel"
        style={{
          padding: '12px 18px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              width: 34,
              height: 34,
              borderRadius: 10,
              background: 'linear-gradient(135deg, #ff6b35, #ff9f1c)',
              display: 'grid',
              placeItems: 'center',
              fontWeight: 800,
              color: '#fff',
            }}
          >
            C
          </div>
          <span style={{ fontWeight: 800, fontSize: 17, letterSpacing: '0.02em' }}>{t.appName}</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '5px 10px',
              borderRadius: 12,
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={username}
                style={{ width: 26, height: 26, borderRadius: 6, objectFit: 'cover' }}
              />
            ) : (
              <div
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 6,
                  background: 'rgba(56, 189, 248, 0.2)',
                  display: 'grid',
                  placeItems: 'center',
                  fontSize: 12,
                  fontWeight: 700,
                }}
              >
                {username.slice(0, 1).toUpperCase()}
              </div>
            )}
            <span style={{ fontSize: 13, fontWeight: 600 }}>{username}</span>
          </div>

          <button
            type="button"
            className="chaos-btn"
            onClick={() => {
              soundEngine.play('click');
              onOpenSettings();
            }}
          >
            {t.navSettings}
          </button>
        </div>
      </header>

      {/* Основная сетка в духе референса: слева серверы/ChaosSMP, по центру персонаж, справа новости/Java */}
      <main
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(240px, 300px) minmax(280px, 1fr) minmax(240px, 300px)',
          gap: 16,
          flex: 1,
          alignItems: 'stretch',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="chaos-card">
            <div style={{ fontSize: 12, color: 'var(--accent-primary)', fontWeight: 700 }}>{t.chaosSmpTitle}</div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>{t.chaosSmpDesc}</div>
          </div>

          <DesiredServersList
            title={t.desiredServers}
            selectedServerId={selectedServerId}
            onSelectServer={(srv) => onSelectServer?.(srv)}
          />
        </div>

        <section
          className="chaos-panel"
          style={{
            padding: 20,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: 280,
          }}
        >
          {centerPreviewSlot ?? (
            <div style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>
              <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)' }}>{username}</div>
              <div style={{ fontSize: 12, marginTop: 4 }}>
                {t.versionLabel}: {selectedVersion}
              </div>
            </div>
          )}
        </section>

        <aside style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="chaos-card">
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{t.javaLabel}</div>
            <div style={{ fontSize: 13, fontWeight: 600, marginTop: 4 }}>{javaInfo}</div>
          </div>

          <div className="chaos-panel" style={{ padding: 16, flex: 1 }}>
            <h3 style={{ margin: '0 0 10px', fontSize: 15, fontWeight: 700 }}>{t.newsTitle}</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {newsItems.map((item) => (
                <div key={item.id} className="chaos-card" style={{ padding: 10 }}>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{item.title}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 3 }}>{item.date}</div>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </main>

      {/* Нижняя панель: выбор версии и главная анимированная кнопка запуска */}
      <footer
        className="chaos-panel"
        style={{
          padding: '14px 20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <label htmlFor="chaos-version-select" style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            {t.versionLabel}:
          </label>
          <select
            id="chaos-version-select"
            value={selectedVersion}
            onChange={(e) => {
              soundEngine.play('tab');
              onSelectVersion(e.target.value);
            }}
            style={{
              background: 'rgba(15, 20, 30, 0.9)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 10,
              padding: '8px 12px',
              fontSize: 13,
            }}
          >
            {versions.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {launchState === 'error' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 12, color: 'var(--danger)' }}>{launchError}</span>
              {onOpenLog && (
                <button
                  type="button"
                  className="chaos-btn"
                  onClick={() => {
                    soundEngine.play('click');
                    onOpenLog();
                  }}
                >
                  {t.openLog}
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            className="chaos-launch-btn"
            data-state={launchState}
            disabled={launchState === 'downloading' || launchState === 'preparing'}
            onClick={() => {
              soundEngine.play(launchState === 'error' ? 'error' : 'confirm');
              onLaunch();
            }}
          >
            {t.launchStates[launchState]}
          </button>
        </div>
      </footer>
    </div>
  );
};
