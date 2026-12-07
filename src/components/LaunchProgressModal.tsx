import React from 'react';
import { AppLang, TRANSLATIONS } from '../i18n/translations';
import { soundEngine } from '../utils/soundEngine';

interface LaunchProgressModalProps {
  lang: AppLang;
  visible: boolean;
  stageText: string;
  progressPercent: number;
  errorMessage?: string | null;
  onOpenLog: () => void;
  onClose: () => void;
}

export const LaunchProgressModal: React.FC<LaunchProgressModalProps> = ({
  lang,
  visible,
  stageText,
  progressPercent,
  errorMessage,
  onOpenLog,
  onClose,
}) => {
  if (!visible) return null;

  const t = TRANSLATIONS[lang];
  const clamped = Math.max(0, Math.min(100, Math.round(progressPercent)));

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(5, 8, 13, 0.78)',
        backdropFilter: 'blur(8px)',
        display: 'grid',
        placeItems: 'center',
        padding: 18,
        zIndex: 50,
      }}
    >
      <div className="chaos-panel chaos-fade-in" style={{ width: '100%', maxWidth: 460, padding: 22 }}>
        <div style={{ fontSize: 16, fontWeight: 700 }}>
          {errorMessage ? t.launchStates.error : t.launchStates.preparing}
        </div>
        <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 6 }}>
          {errorMessage ?? stageText}
        </div>

        {!errorMessage && (
          <div style={{ marginTop: 16 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: 12,
                marginBottom: 6,
              }}
            >
              <span>{stageText}</span>
              <span>{clamped}%</span>
            </div>
            <div
              style={{
                width: '100%',
                height: 10,
                borderRadius: 999,
                background: 'rgba(255,255,255,0.08)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${clamped}%`,
                  height: '100%',
                  background: 'linear-gradient(90deg, #ff6b35, #38bdf8)',
                  transition: 'width 180ms ease-out',
                }}
              />
            </div>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
          {errorMessage && (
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
          <button
            type="button"
            className="chaos-btn"
            onClick={() => {
              soundEngine.play('click');
              onClose();
            }}
          >
            ✕
          </button>
        </div>
      </div>
    </div>
  );
};
