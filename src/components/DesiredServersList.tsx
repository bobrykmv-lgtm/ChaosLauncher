import React from 'react';
import { soundEngine } from '../utils/soundEngine';

export interface DesiredServerItem {
  id: string;
  name: string;
  address: string;
  tag: string;
  featured?: boolean;
}

interface DesiredServersListProps {
  title: string;
  selectedServerId?: string;
  onSelectServer: (server: DesiredServerItem) => void;
  servers?: DesiredServerItem[];
}

export const DEFAULT_DESIRED_SERVERS: DesiredServerItem[] = [
  {
    id: 'chaossmp',
    name: 'ChaosSMP',
    address: 'chaossmpgood.mcsh.gg',
    tag: 'SMP / Anarchy',
    featured: true,
  },
  {
    id: 'vanilla-hub',
    name: 'Chaos Hub',
    address: 'play.chaossmp.local',
    tag: 'Lobby',
  },
  {
    id: 'test-arena',
    name: 'PvP & Tests',
    address: 'arena.chaossmp.local',
    tag: 'Practice',
  },
];

export const DesiredServersList: React.FC<DesiredServersListProps> = ({
  title,
  selectedServerId,
  onSelectServer,
  servers = DEFAULT_DESIRED_SERVERS,
}) => {
  return (
    <section className="chaos-panel" style={{ padding: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>{title}</h3>
        <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{servers.length}</span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {servers.map((srv) => {
          const active = srv.id === selectedServerId;
          return (
            <button
              key={srv.id}
              type="button"
              onClick={() => {
                soundEngine.play('confirm');
                onSelectServer(srv);
              }}
              className="chaos-card"
              style={{
                width: '100%',
                textAlign: 'left',
                cursor: 'pointer',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                borderColor: active ? 'var(--border-accent)' : undefined,
              }}
            >
              <div>
                <div style={{ fontWeight: 600, fontSize: 14 }}>
                  {srv.name}{' '}
                  {srv.featured && (
                    <span
                      style={{
                        marginLeft: 6,
                        fontSize: 11,
                        padding: '2px 7px',
                        borderRadius: 999,
                        background: 'rgba(255, 107, 53, 0.18)',
                        color: '#ff946b',
                      }}
                    >
                      MAIN
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                  {srv.address}
                </div>
              </div>
              <span style={{ fontSize: 11, color: 'var(--accent-secondary)', fontWeight: 600 }}>
                {srv.tag}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
};
