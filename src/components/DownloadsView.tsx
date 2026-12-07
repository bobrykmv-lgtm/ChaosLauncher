import React, { useMemo, useState } from 'react';
import { AppLang, TRANSLATIONS } from '../i18n/translations';
import { soundEngine } from '../utils/soundEngine';

export type DownloadCategory = 'mods' | 'resourcepacks' | 'shaders' | 'modpacks';

export interface CatalogItem {
  id: string;
  category: DownloadCategory;
  title: string;
  description: string;
  imageUrl: string;
  mcVersion: string;
  compatibility: string;
  author?: string;
}

interface DownloadsViewProps {
  lang: AppLang;
  items: CatalogItem[];
  installingId?: string | null;
  installedIds?: Record<string, boolean>;
  statusMessage?: string | null;
  onInstallItem: (item: CatalogItem) => Promise<void> | void;
  onBack: () => void;
}

const TAB_LABELS: Record<AppLang, Record<DownloadCategory, string>> = {
  uk: {
    mods: 'Моди',
    resourcepacks: 'Ресурс-паки',
    shaders: 'Шейдери',
    modpacks: 'Модпаки',
  },
  ru: {
    mods: 'Моды',
    resourcepacks: 'Ресурс-паки',
    shaders: 'Шейдеры',
    modpacks: 'Модпаки',
  },
  en: {
    mods: 'Mods',
    resourcepacks: 'Resource Packs',
    shaders: 'Shaders',
    modpacks: 'Modpacks',
  },
};

export const DownloadsView: React.FC<DownloadsViewProps> = ({
  lang,
  items,
  installingId,
  installedIds = {},
  statusMessage,
  onInstallItem,
  onBack,
}) => {
  const [activeTab, setActiveTab] = useState<DownloadCategory>('mods');
  const [query, setQuery] = useState('');
  const t = TRANSLATIONS[lang];

  const visibleItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter(
      (item) =>
        item.category === activeTab &&
        (!q ||
          item.title.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          (item.author && item.author.toLowerCase().includes(q)))
    );
  }, [items, activeTab, query]);

  return (
    <div className="chaos-shell chaos-fade-in">
      <header
        className="chaos-panel"
        style={{
          padding: '14px 20px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {(Object.keys(TAB_LABELS[lang]) as DownloadCategory[]).map((cat) => (
            <button
              key={cat}
              type="button"
              className="chaos-btn"
              style={{
                borderColor: activeTab === cat ? 'var(--border-accent)' : undefined,
                background: activeTab === cat ? 'rgba(255, 107, 53, 0.18)' : undefined,
              }}
              onClick={() => {
                soundEngine.play('tab');
                setActiveTab(cat);
              }}
            >
              {TAB_LABELS[lang][cat]}
            </button>
          ))}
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

      <div className="chaos-panel" style={{ padding: 14, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Пошук / Search..."
          style={{
            flex: 1,
            minWidth: 200,
            background: 'rgba(12, 16, 25, 0.95)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 10,
            padding: '8px 12px',
          }}
        />
        {statusMessage && (
          <span style={{ fontSize: 12, color: 'var(--accent-secondary)' }}>{statusMessage}</span>
        )}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
          gap: 14,
        }}
      >
        {visibleItems.map((item) => {
          const isBusy = installingId === item.id;
          const isInstalled = Boolean(installedIds[item.id]);

          return (
            <article
              key={item.id}
              className="chaos-card"
              style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
            >
              <img
                src={item.imageUrl}
                alt={item.title}
                loading="lazy"
                style={{ width: '100%', height: 130, objectFit: 'cover', borderRadius: 10 }}
              />
              <div style={{ fontWeight: 700, fontSize: 15 }}>{item.title}</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{item.description}</div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                MC {item.mcVersion} • {item.compatibility}
                {item.author ? ` • ${item.author}` : ''}
              </div>

              <button
                type="button"
                className="chaos-launch-btn"
                style={{
                  marginTop: 'auto',
                  minWidth: 0,
                  padding: '10px 14px',
                  fontSize: 13,
                }}
                disabled={isBusy}
                onClick={async () => {
                  soundEngine.play('confirm');
                  try {
                    await onInstallItem(item);
                    soundEngine.play('success');
                  } catch {
                    soundEngine.play('error');
                  }
                }}
              >
                {isBusy ? 'Скачування...' : isInstalled ? 'Скачати ще раз' : 'Скачати'}
              </button>
            </article>
          );
        })}
      </div>
    </div>
  );
};
