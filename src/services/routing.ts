import type { TransportMode } from '../domain/itinerary';
import type { Coordinates } from '../domain/types';

/**
 * Rotas reais pelas ruas com o OpenRouteService (plano gratuito: 2.000 pedidos/dia, 40/minuto).
 * A chave vem de EXPO_PUBLIC_ORS_API_KEY (ficheiro .env.local, fora do Git); cria-se em account.heigit.org.
 * Nota: na Fase 4 a chave passa para o servidor intermédio, como a especificação pede.
 */
// Endereço novo (api.openrouteservice.org foi descontinuado a favor de api.heigit.org).
export const ORS_URL = 'https://api.heigit.org/openrouteservice/v2/directions';

export function orsApiKey(): string | null {
  const key = process.env.EXPO_PUBLIC_ORS_API_KEY;
  return key && key.trim() && !key.includes('COLA_AQUI') ? key.trim() : null;
}

const PROFILE: Record<TransportMode, string> = {
  walking: 'foot-walking',
  cycling: 'cycling-regular',
  taxi: 'driving-car',
  car: 'driving-car',
};

export interface RouteResult {
  distanceM: number;
  durationS: number;
  /** Linha da rota [longitude, latitude][] para desenhar no mapa. */
  geometry: [number, number][];
  /** Distância e tempo de cada troço entre paragens. */
  legs: { distanceM: number; durationS: number }[];
}

export class RoutingHttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Chave da cache: transporte + coordenadas arredondadas (~1 m). */
export function routeCacheKey(mode: TransportMode, waypoints: Coordinates[]): string {
  return `${PROFILE[mode]}:${waypoints.map((w) => `${w.longitude.toFixed(5)},${w.latitude.toFixed(5)}`).join(';')}`;
}

export async function fetchRoute(
  mode: TransportMode,
  waypoints: Coordinates[],
  apiKey: string,
  signal?: AbortSignal,
): Promise<RouteResult> {
  const res = await fetch(`${ORS_URL}/${PROFILE[mode]}/geojson`, {
    method: 'POST',
    signal,
    headers: {
      Authorization: apiKey,
      'Content-Type': 'application/json',
      Accept: 'application/json, application/geo+json',
    },
    body: JSON.stringify({
      coordinates: waypoints.map((w) => [w.longitude, w.latitude]),
      instructions: false,
      // Pontos pouco acessíveis (praças, jardins): procura a rua mais próxima num raio maior.
      radiuses: waypoints.map(() => 1000),
    }),
  });
  if (!res.ok) {
    let message = `routing ${res.status}`;
    try {
      const body = (await res.json()) as { error?: { message?: string } | string };
      message = typeof body.error === 'string' ? body.error : (body.error?.message ?? message);
    } catch {
      // resposta sem JSON
    }
    throw new RoutingHttpError(res.status, message);
  }
  return parseOrsGeoJson(await res.json());
}

interface OrsGeoJson {
  features?: {
    geometry?: { coordinates?: [number, number][] };
    properties?: {
      summary?: { distance?: number; duration?: number };
      segments?: { distance?: number; duration?: number }[];
    };
  }[];
}

export function parseOrsGeoJson(json: OrsGeoJson): RouteResult {
  const f = json.features?.[0];
  if (!f?.geometry?.coordinates?.length) throw new Error('routing: resposta sem rota');
  const summary = f.properties?.summary ?? {};
  return {
    distanceM: summary.distance ?? 0,
    durationS: summary.duration ?? 0,
    geometry: f.geometry.coordinates.map(([lon, lat]) => [lon, lat]),
    legs: (f.properties?.segments ?? []).map((s) => ({ distanceM: s.distance ?? 0, durationS: s.duration ?? 0 })),
  };
}
