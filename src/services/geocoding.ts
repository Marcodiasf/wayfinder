import type { CategoryId } from '../domain/categories';
import type { Coordinates } from '../domain/types';

/**
 * Pesquisa de locais por nome (geocodificação) com o Nominatim, o serviço oficial do OpenStreetMap.
 * Serviço público gratuito e sem chave, com regras de uso que esta implementação cumpre:
 *  - no máximo 1 pedido por segundo;
 *  - User-Agent que identifica a app;
 *  - sem pesquisa automática enquanto se escreve (só quando o utilizador pede);
 *  - resultados guardados em cache para não repetir pedidos iguais.
 * Para trocar de fornecedor (MapTiler, Mapbox…), basta outra implementação de `searchPlaces`.
 */
export const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';

/** Os serviços OSM recusam pedidos com o User-Agent genérico das bibliotecas HTTP. */
export const USER_AGENT = 'Wayfinder/1.0 (+https://github.com/Marcodiasf/wayfinder)';

const MIN_INTERVAL_MS = 1100;

export interface PlaceResult {
  id: string;
  name: string;
  /** Linha secundária: rua, cidade, país. */
  address: string;
  coordinates: Coordinates;
  /** Categoria sugerida a partir das etiquetas OSM, se for reconhecível. */
  suggestedCategory: CategoryId | null;
}

/** Erro devolvido pelo serviço (o pedido chegou lá, mas foi recusado). Erros de rede são outros. */
export class GeocodingHttpError extends Error {
  constructor(public status: number) {
    super(`geocoding ${status}`);
  }
}

export interface NominatimPlace {
  place_id?: number;
  osm_type?: string;
  osm_id?: number;
  lat?: string;
  lon?: string;
  name?: string;
  display_name?: string;
  category?: string;
  class?: string;
  type?: string;
  address?: Record<string, string | undefined>;
}

export interface SearchOptions {
  /** Ponto para dar prioridade a resultados próximos (ex.: o centro da viagem). */
  near?: Coordinates | null;
  language?: string;
  limit?: number;
  signal?: AbortSignal;
}

const cache = new Map<string, PlaceResult[]>();
let lastRequestAt = 0;

export async function searchPlaces(query: string, opts: SearchOptions = {}): Promise<PlaceResult[]> {
  const q = query.trim();
  const near = opts.near;
  const key = [q.toLowerCase(), opts.language ?? '', near ? `${near.latitude.toFixed(2)},${near.longitude.toFixed(2)}` : ''].join('|');
  const cached = cache.get(key);
  if (cached) return cached;

  const params: Record<string, string> = {
    q,
    format: 'jsonv2',
    addressdetails: '1',
    limit: String(opts.limit ?? 8),
  };
  if (opts.language) params['accept-language'] = opts.language;
  if (near) {
    // Caixa de ~0,5° à volta do centro da viagem: dá prioridade sem excluir o resto do mundo.
    const d = 0.25;
    params.viewbox = [near.longitude - d, near.latitude + d, near.longitude + d, near.latitude - d]
      .map((n) => n.toFixed(4))
      .join(',');
  }

  // Respeita o limite de 1 pedido por segundo.
  const wait = lastRequestAt + MIN_INTERVAL_MS - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastRequestAt = Date.now();

  const res = await fetch(`${NOMINATIM_URL}?${toQueryString(params)}`, {
    signal: opts.signal,
    headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
  });
  if (!res.ok) throw new GeocodingHttpError(res.status);
  const results = parseNominatimResults((await res.json()) as NominatimPlace[]);
  cache.set(key, results);
  return results;
}

function toQueryString(params: Record<string, string>): string {
  return Object.entries(params)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
}

export function parseNominatimResults(places: NominatimPlace[]): PlaceResult[] {
  const seen = new Set<string>();
  const results: PlaceResult[] = [];
  for (const p of places) {
    const lat = Number(p.lat);
    const lon = Number(p.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const a = p.address ?? {};
    const street = [a.road ?? a.pedestrian ?? a.square, a.house_number].filter(Boolean).join(' ');
    const city = a.city ?? a.town ?? a.village ?? a.municipality ?? a.suburb;
    const name = p.name || p.display_name?.split(',')[0]?.trim() || street || city;
    if (!name) continue;
    const address = [street, city, a.country].filter((s) => s && s !== name).join(', ');
    const id = p.osm_type && p.osm_id ? `${p.osm_type}${p.osm_id}` : String(p.place_id ?? `${lon},${lat}`);
    if (seen.has(id)) continue;
    seen.add(id);
    results.push({
      id,
      name,
      address,
      coordinates: { latitude: lat, longitude: lon },
      suggestedCategory: categoryFromOsm(p.category ?? p.class, p.type),
    });
  }
  return results;
}

/** Converte etiquetas OSM (chave=valor) numa categoria da app. */
export function categoryFromOsm(key?: string, value?: string): CategoryId | null {
  if (!key) return null;
  const v = value ?? '';
  if (key === 'tourism' && (v === 'museum' || v === 'gallery')) return 'museum';
  if (key === 'amenity' && ['restaurant', 'cafe', 'fast_food', 'food_court', 'ice_cream'].includes(v)) return 'restaurant';
  if (key === 'amenity' && ['bar', 'pub', 'nightclub', 'biergarten'].includes(v)) return 'nightlife';
  if (key === 'historic' || (key === 'tourism' && ['attraction', 'viewpoint', 'artwork'].includes(v))) return 'monument';
  if (key === 'amenity' && v === 'place_of_worship') return 'monument';
  if (key === 'natural' || (key === 'leisure' && ['park', 'garden', 'nature_reserve', 'beach_resort'].includes(v))) {
    return 'nature';
  }
  if (key === 'shop' || (key === 'amenity' && v === 'marketplace')) return 'shopping';
  return null;
}
