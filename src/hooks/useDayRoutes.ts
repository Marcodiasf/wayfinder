import { useEffect, useState } from 'react';

import type { ItineraryRepo } from '@/db/repositories/itinerary';
import { estimateRoute, type Itinerary, type TransportMode } from '@/domain/itinerary';
import { fetchRoute, orsApiKey, routeCacheKey, RoutingHttpError, type RouteResult } from '@/services/routing';

export interface DayRoute {
  mode: TransportMode;
  status: 'loading' | 'ready';
  /** true quando os valores são uma estimativa (sem chave, sem rede ou erro do serviço). */
  estimated: boolean;
  distanceM: number;
  durationS: number;
  geometry: [number, number][] | null;
  legs: { distanceM: number; durationS: number }[];
  error: string | null;
}

/** Intervalo mínimo entre pedidos ao serviço (limite gratuito: 40 por minuto). */
const MIN_INTERVAL_MS = 1600;
let lastRequestAt = 0;

function estimateFor(legsM: number[], mode: TransportMode): Omit<DayRoute, 'status' | 'error'> {
  const legs = legsM.map((m) => estimateRoute(m, mode));
  return {
    mode,
    estimated: true,
    distanceM: legs.reduce((s, l) => s + l.distanceM, 0),
    durationS: legs.reduce((s, l) => s + l.durationS, 0),
    geometry: null,
    legs,
  };
}

function fromRoute(route: RouteResult, mode: TransportMode): Omit<DayRoute, 'status' | 'error'> {
  return { mode, estimated: false, ...route };
}

/**
 * Rotas reais de cada dia do roteiro: usa a cache local e só pede ao OpenRouteService
 * as que faltam, uma de cada vez. Enquanto espera (ou se falhar) mostra uma estimativa.
 */
export function useDayRoutes(
  plan: Itinerary | undefined,
  modes: Record<number, TransportMode>,
  repo: ItineraryRepo,
): Record<number, DayRoute> {
  const [routes, setRoutes] = useState<Record<number, DayRoute>>({});

  const requests = (plan?.days ?? [])
    .filter((d) => d.waypoints.length >= 2)
    .map((d) => {
      const mode = modes[d.day] ?? d.suggestedMode;
      return { day: d.day, mode, legsM: d.legsM, waypoints: d.waypoints, key: routeCacheKey(mode, d.waypoints) };
    });
  const signature = requests.map((r) => `${r.day}=${r.key}`).join('|');

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const apiKey = orsApiKey();

    // Mostra já as estimativas; as rotas reais substituem-nas à medida que chegam.
    setRoutes(
      Object.fromEntries(
        requests.map((r) => [r.day, { ...estimateFor(r.legsM, r.mode), status: apiKey ? 'loading' : 'ready', error: null }]),
      ),
    );

    (async () => {
      for (const r of requests) {
        if (cancelled) return;
        let result: DayRoute;
        try {
          let route = await repo.getCachedRoute(r.key);
          if (!route && apiKey) {
            const wait = lastRequestAt + MIN_INTERVAL_MS - Date.now();
            if (wait > 0) await new Promise((res) => setTimeout(res, wait));
            if (cancelled) return;
            lastRequestAt = Date.now();
            route = await fetchRoute(r.mode, r.waypoints, apiKey, controller.signal);
            await repo.putCachedRoute(r.key, route);
          }
          result = route
            ? { ...fromRoute(route, r.mode), status: 'ready', error: null }
            : { ...estimateFor(r.legsM, r.mode), status: 'ready', error: null };
        } catch (e) {
          if (cancelled) return;
          const message = e instanceof RoutingHttpError ? `${e.status}: ${e.message}` : e instanceof Error ? e.message : String(e);
          console.warn('[rotas]', message);
          result = { ...estimateFor(r.legsM, r.mode), status: 'ready', error: message };
        }
        if (!cancelled) setRoutes((prev) => ({ ...prev, [r.day]: result }));
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
    // `signature` resume os pedidos: só recalcula quando mudam paragens, alojamentos ou transportes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, repo]);

  return routes;
}
