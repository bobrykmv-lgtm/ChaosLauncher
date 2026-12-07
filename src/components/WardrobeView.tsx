import React, { useRef, useState } from 'react';
import { AppLang, TRANSLATIONS } from '../i18n/translations';
import { soundEngine } from '../utils/soundEngine';

export type SkinModelType = 'classic' | 'slim';

interface WardrobeViewProps {
  lang: AppLang;
  username: string;
  skinUrl: string;
  modelType: SkinModelType;
  onChangeSkinUrl: (nextUrl: string) => void;
  onUploadSkinFile: (file: File) => void;
  onChangeModelType: (nextModel: SkinModelType) => void;
  onBack: () => void;
}

export const WardrobeView: React.FC<WardrobeViewProps> = ({
  lang,
  username,
  skinUrl,
  modelType,
  onChangeSkinUrl,
  onUploadSkinFile,
  onChangeModelType,
  onBack,
}) => {
  const t = TRANSLATIONS[lang];
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragStartRef = useRef<{ x: number; yaw: number } | null>(null);

  const [yaw, setYaw] = useState<number>(22);
  const [customUrl, setCustomUrl] = useState<string>(skinUrl);

  const normalizeYaw = (deg: number) => {
    const wrapped = ((deg + 180) % 360 + 360) % 360 - 180;
    return Math.round(wrapped);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = { x: e.clientX, yaw };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    setYaw(normalizeYaw(dragStartRef.current.yaw + dx * 0.65));
  };

  const handlePointerUp = () => {
    dragStartRef.current = null;
  };

  const armWidth = modelType === 'slim' ? 14 : 18;
  const armOffset = modelType === 'slim' ? 43 : 45;

  return (
    <div className="chaos-shell chaos-fade-in">
      <header
        className="chaos-panel"
        style={{ padding: '14px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
      >
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent-secondary)', letterSpacing: '0.06em' }}>
            3D PROFILE STUDIO
          </div>
          <h2 style={{ margin: '2px 0 0', fontSize: 18 }}>{t.navWardrobe}</h2>
        </div>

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
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(320px, 1.35fr) minmax(280px, 1fr)', gap: 16, flex: 1 }}>
        {/* Велике інтерактивне 3D-відображення персонажа */}
        <section
          className="chaos-panel"
          style={{
            padding: 20,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            minHeight: 420,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>{username}</span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="chaos-btn"
                onClick={() => {
                  soundEngine.play('tab');
                  setYaw(0);
                }}
              >
                Front
              </button>
              <button
                type="button"
                className="chaos-btn"
                onClick={() => {
                  soundEngine.play('tab');
                  setYaw(180);
                }}
              >
                Back
              </button>
            </div>
          </div>

          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{
              flex: 1,
              margin: '14px 0',
              borderRadius: 16,
              background:
                'radial-gradient(circle at 50% 35%, rgba(56, 189, 248, 0.14), rgba(10, 14, 22, 0.72) 70%)',
              border: '1px solid var(--border-subtle)',
              display: 'grid',
              placeItems: 'center',
              cursor: 'grab',
              userSelect: 'none',
              touchAction: 'none',
              perspective: 900,
              overflow: 'hidden',
            }}
          >
            {/* 3D-фігурка персонажа (голова, тулуб, руки, ноги) */}
            <div
              style={{
                position: 'relative',
                width: 140,
                height: 250,
                transformStyle: 'preserve-3d',
                transform: `rotateY(${yaw}deg)`,
                transition: dragStartRef.current ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              {/* Голова */}
              <div
                style={{
                  position: 'absolute',
                  top: 8,
                  left: '50%',
                  width: 56,
                  height: 56,
                  marginLeft: -28,
                  borderRadius: 6,
                  border: '2px solid rgba(255,255,255,0.22)',
                  backgroundImage: `url(${skinUrl})`,
                  backgroundSize: '448px 448px',
                  backgroundPosition: '-56px -56px',
                  imageRendering: 'pixelated',
                  boxShadow: '0 8px 20px rgba(0,0,0,0.45)',
                }}
              />

              {/* Тулуб */}
              <div
                style={{
                  position: 'absolute',
                  top: 68,
                  left: '50%',
                  width: 56,
                  height: 76,
                  marginLeft: -28,
                  borderRadius: 5,
                  border: '2px solid rgba(255,255,255,0.16)',
                  backgroundImage: `url(${skinUrl})`,
                  backgroundSize: '448px 448px',
                  backgroundPosition: '-140px -140px',
                  imageRendering: 'pixelated',
                }}
              />

              {/* Ліва рука */}
              <div
                style={{
                  position: 'absolute',
                  top: 68,
                  left: '50%',
                  width: armWidth,
                  height: 76,
                  marginLeft: -(28 + armWidth + 2),
                  borderRadius: 5,
                  border: '2px solid rgba(255,255,255,0.14)',
                  backgroundImage: `url(${skinUrl})`,
                  backgroundSize: '448px 448px',
                  backgroundPosition: '-308px -140px',
                  imageRendering: 'pixelated',
                }}
              />

              {/* Права рука */}
              <div
                style={{
                  position: 'absolute',
                  top: 68,
                  left: '50%',
                  width: armWidth,
                  height: 76,
                  marginLeft: armOffset - 15,
                  borderRadius: 5,
                  border: '2px solid rgba(255,255,255,0.14)',
                  backgroundImage: `url(${skinUrl})`,
                  backgroundSize: '448px 448px',
                  backgroundPosition: '-252px -364px',
                  imageRendering: 'pixelated',
                }}
              />

              {/* Ліва нога */}
              <div
                style={{
                  position: 'absolute',
                  top: 148,
                  left: '50%',
                  width: 26,
                  height: 82,
                  marginLeft: -28,
                  borderRadius: 5,
                  border: '2px solid rgba(255,255,255,0.14)',
                  backgroundImage: `url(${skinUrl})`,
                  backgroundSize: '448px 448px',
                  backgroundPosition: '-28px -140px',
                  imageRendering: 'pixelated',
                }}
              />

              {/* Права нога */}
              <div
                style={{
                  position: 'absolute',
                  top: 148,
                  left: '50%',
                  width: 26,
                  height: 82,
                  marginLeft: 2,
                  borderRadius: 5,
                  border: '2px solid rgba(255,255,255,0.14)',
                  backgroundImage: `url(${skinUrl})`,
                  backgroundSize: '448px 448px',
                  backgroundPosition: '-140px -364px',
                  imageRendering: 'pixelated',
                }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)', minWidth: 68 }}>{yaw}°</span>
            <input
              type="range"
              min={-180}
              max={180}
              value={yaw}
              onChange={(e) => setYaw(Number(e.target.value))}
              style={{ flex: 1 }}
            />
          </div>
        </section>

        {/* Панель керування скіном, аватаром та моделлю */}
        <aside style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="chaos-card" style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: 12,
                border: '1px solid var(--border-subtle)',
                backgroundImage: `url(${skinUrl})`,
                backgroundSize: '512px 512px',
                backgroundPosition: '-64px -64px',
                imageRendering: 'pixelated',
                flexShrink: 0,
              }}
            />
            <div>
              <div style={{ fontSize: 14, fontWeight: 700 }}>Avatar Preview</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                Model: {modelType === 'slim' ? 'Slim (Alex)' : 'Classic (Steve)'}
              </div>
            </div>
          </div>

          <div className="chaos-card">
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Character Model</div>
            <div style={{ display: 'flex', gap: 8 }}>
              {(['classic', 'slim'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  className="chaos-btn"
                  style={{
                    flex: 1,
                    borderColor: modelType === m ? 'var(--border-accent)' : undefined,
                    background: modelType === m ? 'rgba(255, 107, 53, 0.18)' : undefined,
                  }}
                  onClick={() => {
                    soundEngine.play('tab');
                    onChangeModelType(m);
                  }}
                >
                  {m === 'classic' ? 'Classic' : 'Slim'}
                </button>
              ))}
            </div>
          </div>

          <div className="chaos-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: 13, fontWeight: 600 }}>Upload Skin (.PNG)</div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png"
              style={{ display: 'none' }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                soundEngine.play('confirm');
                onUploadSkinFile(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              className="chaos-btn"
              onClick={() => {
                soundEngine.play('click');
                fileInputRef.current?.click();
              }}
            >
              Choose PNG Skin
            </button>
          </div>

          <div className="chaos-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <label style={{ fontSize: 13, fontWeight: 600 }}>Skin URL / Path</label>
            <input
              type="text"
              value={customUrl}
              onChange={(e) => setCustomUrl(e.target.value)}
              placeholder="https://... or asset://..."
              style={{
                background: 'rgba(12, 16, 25, 0.95)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 10,
                padding: '8px 12px',
              }}
            />
            <button
              type="button"
              className="chaos-launch-btn"
              style={{ minWidth: 0, padding: '10px 14px', fontSize: 13 }}
              onClick={() => {
                soundEngine.play('confirm');
                onChangeSkinUrl(customUrl.trim());
              }}
            >
              Apply Skin
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};
