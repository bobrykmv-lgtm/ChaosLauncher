import React, { useState } from 'react';
import { AppLang, TRANSLATIONS } from '../i18n/translations';
import { soundEngine } from '../utils/soundEngine';

export interface LauncherSettings {
  lang: AppLang;
  soundEnabled: boolean;
  soundVolume: number;
  ramMb: number;
  javaPath: string;
  minecraftVersion: string;
  resolutionWidth: number;
  resolutionHeight: number;
  fullscreen: boolean;
  jvmArgs: string;
  gameDir: string;
  modsEnabled: boolean;
  afterLaunchAction: 'hide' | 'keep' | 'close';
}

interface ChaosSettingsViewProps {
  settings: LauncherSettings;
  availableJava: string[];
  availableVersions: string[];
  onChange: (next: LauncherSettings) => void;
  onSave: () => void;
  onBack: () => void;
}

type SettingsTab = 'general' | 'game' | 'jvm';

export const ChaosSettingsView: React.FC<ChaosSettingsViewProps> = ({
  settings,
  availableJava,
  availableVersions,
  onChange,
  onSave,
  onBack,
}) => {
  const [tab, setTab] = useState<SettingsTab>('general');
  const t = TRANSLATIONS[settings.lang];

  const updateField = <K extends keyof LauncherSettings>(key: K, value: LauncherSettings[K]) => {
    const next = { ...settings, [key]: value };
    onChange(next);
    if (key === 'soundEnabled' || key === 'soundVolume') {
      soundEngine.configure(
        key === 'soundEnabled' ? Boolean(value) : next.soundEnabled,
        key === 'soundVolume' ? Number(value) : next.soundVolume
      );
    }
  };

  return (
    <div className="chaos-shell chaos-fade-in">
      <header
        className="chaos-panel"
        style={{
          padding: '14px 20px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          borderColor: 'var(--border-accent)',
        }}
      >
        <div>
          <div
            style={{
              fontSize: 11,
              fontWeight: 700,
              color: 'var(--accent-primary)',
              letterSpacing: '0.06em',
            }}
          >
            CHAOSSMP EDITION
          </div>
          <h2 style={{ margin: '2px 0 0', fontSize: 18 }}>{t.navSettings}</h2>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button
            type="button"
            className="chaos-btn"
            onClick={() => {
              soundEngine.play('click');
              onBack();
            }}
          >
            ← {t.navHome}
          </button>
          <button
            type="button"
            className="chaos-launch-btn"
            style={{ minWidth: 130, padding: '10px 18px', fontSize: 14 }}
            onClick={() => {
              soundEngine.play('confirm');
              onSave();
            }}
          >
            OK
          </button>
        </div>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr', gap: 16, flex: 1 }}>
        <nav
          className="chaos-panel"
          style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}
        >
          {(
            [
              { id: 'general', label: 'UI / Audio / Language' },
              { id: 'game', label: 'Minecraft / RAM / Java' },
              { id: 'jvm', label: 'JVM / Folder / Launch' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              className="chaos-btn"
              style={{
                textAlign: 'left',
                borderColor: tab === item.id ? 'var(--border-accent)' : undefined,
                background: tab === item.id ? 'rgba(255, 107, 53, 0.16)' : undefined,
              }}
              onClick={() => {
                soundEngine.play('tab');
                setTab(item.id);
              }}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <section
          className="chaos-panel"
          style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}
        >
          {tab === 'general' && (
            <>
              <div className="chaos-card">
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 8 }}>
                  Language (uk / ru / en)
                </label>
                <select
                  value={settings.lang}
                  onChange={(e) => {
                    soundEngine.play('tab');
                    updateField('lang', e.target.value as AppLang);
                  }}
                  style={{
                    background: 'rgba(12, 16, 25, 0.95)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 10,
                    padding: '8px 12px',
                  }}
                >
                  <option value="uk">Українська</option>
                  <option value="ru">Русский</option>
                  <option value="en">English</option>
                </select>
              </div>

              <div
                className="chaos-card"
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>Sound Effects</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    Clicks, tabs, confirmations, downloads, errors
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.soundEnabled}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    updateField('soundEnabled', checked);
                    if (checked) soundEngine.play('confirm');
                  }}
                />
              </div>

              <div className="chaos-card">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: 13,
                    fontWeight: 600,
                  }}
                >
                  <span>Sound Volume</span>
                  <span>{Math.round(settings.soundVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.soundVolume}
                  disabled={!settings.soundEnabled}
                  onChange={(e) => updateField('soundVolume', parseFloat(e.target.value))}
                  onMouseUp={() => soundEngine.play('click')}
                  style={{ width: '100%', marginTop: 8 }}
                />
              </div>
            </>
          )}

          {tab === 'game' && (
            <>
              <div className="chaos-card">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: 13,
                    fontWeight: 600,
                  }}
                >
                  <span>RAM Allocation</span>
                  <span>{settings.ramMb} MB</span>
                </div>
                <input
                  type="range"
                  min={1024}
                  max={16384}
                  step={512}
                  value={settings.ramMb}
                  onChange={(e) => updateField('ramMb', Number(e.target.value))}
                  style={{ width: '100%', marginTop: 8 }}
                />
              </div>

              <div className="chaos-card">
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                  Java Runtime
                </label>
                <select
                  value={settings.javaPath}
                  onChange={(e) => {
                    soundEngine.play('tab');
                    updateField('javaPath', e.target.value);
                  }}
                  style={{
                    width: '100%',
                    background: 'rgba(12, 16, 25, 0.95)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 10,
                    padding: '8px 12px',
                  }}
                >
                  {availableJava.map((j) => (
                    <option key={j} value={j}>
                      {j}
                    </option>
                  ))}
                </select>
              </div>

              <div className="chaos-card">
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                  Minecraft Version
                </label>
                <select
                  value={settings.minecraftVersion}
                  onChange={(e) => {
                    soundEngine.play('tab');
                    updateField('minecraftVersion', e.target.value);
                  }}
                  style={{
                    width: '100%',
                    background: 'rgba(12, 16, 25, 0.95)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 10,
                    padding: '8px 12px',
                  }}
                >
                  {availableVersions.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>

              <div
                className="chaos-card"
                style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}
              >
                <div>
                  <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)' }}>
                    Width
                  </label>
                  <input
                    type="number"
                    value={settings.resolutionWidth}
                    onChange={(e) => updateField('resolutionWidth', Number(e.target.value) || 1280)}
                    style={{
                      width: 110,
                      marginTop: 4,
                      background: 'rgba(12, 16, 25, 0.95)',
                      color: 'var(--text-primary)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 8,
                      padding: '6px 10px',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)' }}>
                    Height
                  </label>
                  <input
                    type="number"
                    value={settings.resolutionHeight}
                    onChange={(e) => updateField('resolutionHeight', Number(e.target.value) || 720)}
                    style={{
                      width: 110,
                      marginTop: 4,
                      background: 'rgba(12, 16, 25, 0.95)',
                      color: 'var(--text-primary)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 8,
                      padding: '6px 10px',
                    }}
                  />
                </div>
                <label
                  style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 14, fontSize: 13 }}
                >
                  <input
                    type="checkbox"
                    checked={settings.fullscreen}
                    onChange={(e) => {
                      soundEngine.play('click');
                      updateField('fullscreen', e.target.checked);
                    }}
                  />
                  Fullscreen
                </label>
              </div>
            </>
          )}

          {tab === 'jvm' && (
            <>
              <div className="chaos-card">
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                  JVM Arguments
                </label>
                <input
                  type="text"
                  value={settings.jvmArgs}
                  onChange={(e) => updateField('jvmArgs', e.target.value)}
                  style={{
                    width: '100%',
                    background: 'rgba(12, 16, 25, 0.95)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 10,
                    padding: '8px 12px',
                  }}
                />
              </div>

              <div className="chaos-card">
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                  Game Folder
                </label>
                <input
                  type="text"
                  value={settings.gameDir}
                  onChange={(e) => updateField('gameDir', e.target.value)}
                  style={{
                    width: '100%',
                    background: 'rgba(12, 16, 25, 0.95)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 10,
                    padding: '8px 12px',
                  }}
                />
              </div>

              <div
                className="chaos-card"
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <span style={{ fontSize: 13, fontWeight: 600 }}>Enable Modifications</span>
                <input
                  type="checkbox"
                  checked={settings.modsEnabled}
                  onChange={(e) => {
                    soundEngine.play('click');
                    updateField('modsEnabled', e.target.checked);
                  }}
                />
              </div>

              <div className="chaos-card">
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                  After Launch Behavior
                </label>
                <select
                  value={settings.afterLaunchAction}
                  onChange={(e) => {
                    soundEngine.play('tab');
                    updateField('afterLaunchAction', e.target.value as LauncherSettings['afterLaunchAction']);
                  }}
                  style={{
                    background: 'rgba(12, 16, 25, 0.95)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 10,
                    padding: '8px 12px',
                  }}
                >
                  <option value="hide">Hide launcher</option>
                  <option value="keep">Keep open</option>
                  <option value="close">Close launcher</option>
                </select>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
};
