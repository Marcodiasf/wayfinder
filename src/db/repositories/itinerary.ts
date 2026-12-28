import { isTransportMode, type TransportMode } from '../../domain/itinerary';
import type { RouteResult } from '../../services/routing';
import type { Db } from '../types';

/** Rotas guardadas há mais do que isto são pedidas de novo (as ruas mudam pouco). */
export const ROUTE_CACHE_MAX_AGE_DAYS = 30;

export function createItineraryRepo(db: Db, now: () => Date = () => new Date()) {
  return {
    /** Transporte escolhido à mão para cada dia (os dias sem escolha usam a sugestão). */
    async getModes(tripId: number): Promise<Record<number, TransportMode>> {
      const rows = await db.getAllAsync<{ day: number; mode: string }>(
        'SELECT day, mode FROM itinerary_modes WHERE trip_id = ?',
        [tripId],
      );
      const modes: Record<number, TransportMode> = {};
      for (const r of rows) if (isTransportMode(r.mode)) modes[r.day] = r.mode;
      return modes;
    },

    /** Guarda (ou, com `null`, apaga) o transporte escolhido para um dia. */
    async setMode(tripId: number, day: number, mode: TransportMode | null): Promise<void> {
      if (mode === null) {
        await db.runAsync('DELETE FROM itinerary_modes WHERE trip_id = ? AND day = ?', [tripId, day]);
        return;
      }
      await db.runAsync(
        `INSERT INTO itinerary_modes (trip_id, day, mode) VALUES (?, ?, ?)
         ON CONFLICT(trip_id, day) DO UPDATE SET mode = excluded.mode`,
        [tripId, day, mode],
      );
    },

    async getCachedRoute(key: string): Promise<RouteResult | null> {
      const row = await db.getFirstAsync<{ data: string; created_at: string }>(
        'SELECT data, created_at FROM route_cache WHERE key = ?',
        [key],
      );
      if (!row) return null;
      const ageDays = (now().getTime() - new Date(row.created_at).getTime()) / 86_400_000;
      if (ageDays > ROUTE_CACHE_MAX_AGE_DAYS) return null;
      try {
        return JSON.parse(row.data) as RouteResult;
      } catch {
        return null;
      }
    },

    async putCachedRoute(key: string, route: RouteResult): Promise<void> {
      await db.runAsync(
        `INSERT INTO route_cache (key, data, created_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET data = excluded.data, created_at = excluded.created_at`,
        [key, JSON.stringify(route), now().toISOString()],
      );
    },
  };
}

export type ItineraryRepo = ReturnType<typeof createItineraryRepo>;
