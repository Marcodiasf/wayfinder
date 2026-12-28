import type { CategoryId } from './categories';
import type { Poi } from './types';

/**
 * Filtros da lista de pontos. Os mesmos filtros serão reutilizados pelo mapa (Fase 2):
 * por dia, por categoria, favoritos e visitados.
 */
export interface PoiFilter {
  categories: CategoryId[]; // vazio = todas
  favoritesOnly: boolean;
  visited: 'all' | 'visited' | 'notVisited';
  day: number | 'all' | 'unpinned';
  query: string;
}

export const EMPTY_FILTER: PoiFilter = {
  categories: [],
  favoritesOnly: false,
  visited: 'all',
  day: 'all',
  query: '',
};

export function filterPois(pois: Poi[], filter: PoiFilter): Poi[] {
  const q = normalize(filter.query.trim());
  return pois.filter((p) => {
    if (filter.categories.length && !filter.categories.includes(p.category)) return false;
    if (filter.favoritesOnly && !p.favorite) return false;
    if (filter.visited === 'visited' && !p.visited) return false;
    if (filter.visited === 'notVisited' && p.visited) return false;
    if (filter.day === 'unpinned' && p.pinnedDay !== null) return false;
    if (typeof filter.day === 'number' && p.pinnedDay !== filter.day) return false;
    if (q && !normalize(`${p.name} ${p.address ?? ''} ${p.notes ?? ''}`).includes(q)) return false;
    return true;
  });
}

/** Ordenação da lista: por visitar primeiro, depois favoritos, depois nome. */
export function sortPois(pois: Poi[], locale: string): Poi[] {
  return [...pois].sort(
    (a, b) =>
      Number(a.visited) - Number(b.visited) ||
      Number(b.favorite) - Number(a.favorite) ||
      a.name.localeCompare(b.name, locale, { sensitivity: 'base' }),
  );
}

export function isFilterActive(filter: PoiFilter): boolean {
  return (
    filter.categories.length > 0 ||
    filter.favoritesOnly ||
    filter.visited !== 'all' ||
    filter.day !== 'all' ||
    filter.query.trim() !== ''
  );
}

function normalize(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}
