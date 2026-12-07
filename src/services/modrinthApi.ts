import { CatalogItem, DownloadCategory } from '../components/DownloadsView';

interface ModrinthSearchHit {
  project_id: string;
  slug: string;
  title: string;
  description: string;
  icon_url: string | null;
  author: string;
  versions: string[];
  categories: string[];
}

interface ModrinthSearchResponse {
  hits: ModrinthSearchHit[];
  total_hits: number;
}

const PROJECT_TYPE_BY_CATEGORY: Record<DownloadCategory, string> = {
  mods: 'mod',
  resourcepacks: 'resourcepack',
  shaders: 'shader',
  modpacks: 'modpack',
};

const KNOWN_LOADERS = new Set(['fabric', 'forge', 'neoforge', 'quilt', 'iris', 'optifine']);

export async function searchModrinthCatalog(params: {
  category: DownloadCategory;
  query: string;
  mcVersion?: string;
  offset?: number;
  limit?: number;
  signal?: AbortSignal;
}): Promise<{ items: CatalogItem[]; totalHits: number }> {
  const { category, query, mcVersion, offset = 0, limit = 12, signal } = params;
  const projectType = PROJECT_TYPE_BY_CATEGORY[category];

  const facets: string[][] = [[`project_type:${projectType}`]];
  if (mcVersion && mcVersion.trim()) {
    facets.push([`versions:${mcVersion.trim()}`]);
  }

  const url = new URL('https://api.modrinth.com/v2/search');
  if (query.trim()) {
    url.searchParams.set('query', query.trim());
  }
  url.searchParams.set('facets', JSON.stringify(facets));
  url.searchParams.set('limit', String(limit));
  url.searchParams.set('offset', String(offset));

  const res = await fetch(url.toString(), {
    signal,
    headers: {
      Accept: 'application/json',
    },
  });

  if (!res.ok) {
    throw new Error(`Modrinth search failed (${res.status})`);
  }

  const data = (await res.json()) as ModrinthSearchResponse;

  const items: CatalogItem[] = data.hits.map((hit) => {
    const loaders = hit.categories.filter((c) => KNOWN_LOADERS.has(c.toLowerCase()));
    const resolvedVersion =
      mcVersion && hit.versions.includes(mcVersion)
        ? mcVersion
        : hit.versions[hit.versions.length - 1] ?? mcVersion ?? '1.21.11';

    return {
      id: hit.slug || hit.project_id,
      category,
      title: hit.title,
      description: hit.description,
      imageUrl: hit.icon_url || 'https://cdn.modrinth.com/data/AANobbMI/icon.png',
      mcVersion: resolvedVersion,
      compatibility: loaders.length > 0 ? loaders.join(' / ') : 'Modrinth',
      author: hit.author,
      loader: loaders[0],
    };
  });

  return {
    items,
    totalHits: data.total_hits,
  };
}
