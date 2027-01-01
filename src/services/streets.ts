import type { BBox, Street } from '../domain/streets';

/**
 * Ruas da zona da viagem, a partir do OpenStreetMap (Overpass API, servidor público da FOSSGIS).
 * Regras de uso: menos de ~100 pedidos e ~10 MB por dia em uso regular, e identificar a app.
 * Aqui é um pedido por zona, guardado no telemóvel (só se repete passados 60 dias).
 */
export const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
export const USER_AGENT = 'Wayfinder/1.0 (+https://github.com/Marcodiasf/wayfinder)';

/**
 * Vias que se percorrem a pé. Ficam de fora autoestradas, acessos privados e os passeios
 * desenhados à parte (footway=sidewalk), que duplicariam a rua ao lado.
 */
const HIGHWAYS = 'primary|secondary|tertiary|unclassified|residential|living_street|pedestrian|footway|path|steps';

export function overpassQuery([w, s, e, n]: BBox): string {
  return `[out:json][timeout:25];
way["highway"~"^(${HIGHWAYS})$"]["footway"!~"sidewalk|crossing"]["access"!~"^(private|no)$"](${s},${w},${n},${e});
out tags geom;`;
}

export class StreetsHttpError extends Error {
  constructor(public status: number) {
    super(`streets ${status}`);
  }
}

export async function fetchStreets(bbox: BBox, signal?: AbortSignal): Promise<Street[]> {
  const res = await fetch(OVERPASS_URL, {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
      'User-Agent': USER_AGENT,
    },
    body: `data=${encodeURIComponent(overpassQuery(bbox))}`,
  });
  if (!res.ok) throw new StreetsHttpError(res.status);
  return parseOverpass(await res.json());
}

interface OverpassElement {
  type?: string;
  id?: number;
  tags?: Record<string, string>;
  geometry?: { lat: number; lon: number }[];
}

export function parseOverpass(json: { elements?: OverpassElement[] }): Street[] {
  const streets: Street[] = [];
  for (const el of json.elements ?? []) {
    if (el.type !== 'way' || typeof el.id !== 'number' || !el.geometry || el.geometry.length < 2) continue;
    streets.push({
      wayId: el.id,
      name: el.tags?.name ?? null,
      highway: el.tags?.highway ?? 'unknown',
      geometry: el.geometry.map((g) => [round6(g.lon), round6(g.lat)]),
    });
  }
  return streets;
}

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;
