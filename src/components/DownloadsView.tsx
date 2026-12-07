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
  loader?: string;
  resolution?: string;
  requirements?: string;
  modsList?: string[];
  screenshots?: string[];
}

interface DownloadsViewProps {
  lang: AppLang;
  items: CatalogItem[];
  installingId?: string | null;
  onInstallItem: (item: CatalogItem) => Promise<void> | void;
  onLaunchModpackProfile?: (item: CatalogItem) => void;
  onBack: () => void;
}

const TAB_LABELS: Record<AppLang, Record<DownloadCategory, string>> = {
  uk: {
    mods: 'Завантажити моди',
    resourcepacks: 'Завантажити ресурспаки',
    shaders: 'Завантажити шейдери',
    modpacks: 'Завантажити модпаки',
  },
  ru: {
    mods: 'Скачать моды',
    resourcepacks: 'Скачать ресурспаки',
    shaders: 'Скачать шейдеры',
    modpacks: 'Скачать модпаки',
  },
  en: {
    mods: 'Download Mods',
    resourcepacks: 'Download Resource Packs',
    shaders: 'Download Shaders',
    modpacks: 'Download Modpacks',
  },
};

export const DownloadsView: React.FC<DownloadsViewProps> = ({
  lang,
  items,
  installingId,
  onInstallItem,
  onLaunchModpackProfile,
  onBack,
}) => {
  const [activeTab, setActiveTab] = useState<DownloadCategory>('mods');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'name' | 'version'>('name');
  const [visibleCount, setVisibleCount] = useState(12);
  const t = TRANSLATIONS[lang];

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter((it) => it.category === activeTab)
      .filter(
        (it) =>
          !q ||
          it.title.toLowerCase().includes(q) ||
          it.description.toLowerCase().includes(q)
      )
      .sort((a, b) =>
        sortBy === 'name'
          ? a.title.localeCompare(b.title)
          : b.mcVersion.localeCompare(a.mcVersion)
      );
  }, [items, activeTab, query, sortBy]);

  const visibleItems = filteredItems.slice(0, visibleCount);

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
                setVisibleCount(12);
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

      <div className="chaos-panel" style={{ padding: 14, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search..."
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
        <select
          value={sortBy}
          onChange={(e) => {
            soundEngine.play('tab');
            setSortBy(e.target.value as 'name' | 'version');
          }}
          style={{
            background: 'rgba(12, 16, 25, 0.95)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 10,
            padding: '8px 12px',
          }}
        >
          <option value="name">A–Z</option>
          <option value="version">MC Version</option>
        </select>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))',
          gap: 14,
        }}
      >
        {visibleItems.map((item) => {
          const isBusy = installingId === item.id;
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
                style={{ width: '100%', height: 135, objectFit: 'cover', borderRadius: 10 }}
              />
              <div style={{ fontWeight: 700, fontSize: 15 }}>{item.title}</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{item.description}</div>

              <div
                style={{
                  fontSize: 11,
                  color: 'var(--text-secondary)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 3,
                }}
              >
                <span>MC: {item.mcVersion}</span>
                <span>{item.compatibility}</span>
                {item.author && <span>Author: {item.author}</span>}
                {item.loader && <span>Loader: {item.loader}</span>}
                {item.resolution && <span>Resolution: {item.resolution}</span>}
                {item.requirements && <span>Req: {item.requirements}</span>}
                {item.modsList && item.modsList.length > 0 && (
                  <span>Mods: {item.modsList.length}</span>
                )}
              </div>

              <div style={{ marginTop: 'auto', display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="chaos-launch-btn"
                  style={{ flex: 1, minWidth: 0, padding: '10px 12px', fontSize: 13 }}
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
                  {isBusy ? '...' : 'Install'}
                </button>

                {item.category === 'modpacks' && onLaunchModpackProfile && (
                  <button
                    type="button"
                    className="chaos-btn"
                    onClick={() => {
                      soundEngine.play('confirm');
                      onLaunchModpackProfile(item);
                    }}
                  >
                    Run
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {visibleItems.length < filteredItems.length && (
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <button
            type="button"
            className="chaos-btn"
            onClick={() => {
              soundEngine.play('click');
              setVisibleCount((prev) => prev + 12);
            }}
          >
            + ({visibleItems.length}/{filteredItems.length})
          </button>
        </div>
      )}
    </div>
  );
};
