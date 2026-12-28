/**
 * Categorias de pontos de interesse.
 * Cada categoria tem cor e símbolo próprios, usados na lista (Fase 1) e nos marcadores do mapa (Fase 2).
 * Os nomes de ícones são do conjunto Ionicons (@expo/vector-icons).
 */
export const CATEGORY_IDS = [
  'museum',
  'restaurant',
  'monument',
  'nature',
  'nightlife',
  'shopping',
  'other',
] as const;

export type CategoryId = (typeof CATEGORY_IDS)[number];

export interface CategoryStyle {
  id: CategoryId;
  color: string;
  icon: string;
}

export const CATEGORIES: Record<CategoryId, CategoryStyle> = {
  museum: { id: 'museum', color: '#7C3AED', icon: 'color-palette' },
  restaurant: { id: 'restaurant', color: '#EA580C', icon: 'restaurant' },
  monument: { id: 'monument', color: '#B45309', icon: 'business' },
  nature: { id: 'nature', color: '#16A34A', icon: 'leaf' },
  nightlife: { id: 'nightlife', color: '#DB2777', icon: 'wine' },
  shopping: { id: 'shopping', color: '#0891B2', icon: 'bag-handle' },
  other: { id: 'other', color: '#64748B', icon: 'location' },
};

/** Estilo dos favoritos (estado independente da categoria). */
export const FAVORITE_COLOR = '#F59E0B';
export const FAVORITE_ICON = 'star';

export function isCategoryId(value: unknown): value is CategoryId {
  return typeof value === 'string' && (CATEGORY_IDS as readonly string[]).includes(value);
}
