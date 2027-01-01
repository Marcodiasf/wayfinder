import type { BBox, Street } from '../../domain/streets';
import type { Db } from '../types';

/** As ruas da zona voltam a ser descarregadas passado este tempo (o mapa muda pouco). */
export const STREETS_MAX_AGE_DAYS = 60;

export interface StreetArea {
  bbox: BBox;
  streets: Street[];
  fetchedAt: string;
}

export function createStreetsRepo(db: Db, now: () => Date = () => new Date()) {
  return {
    async getArea(tripId: number): Promise<StreetArea | null> {
      const row = await db.getFirstAsync<{ west: number; south: number; east: number; north: number; streets: string; fetched_at: string }>(
        'SELECT west, south, east, north, streets, fetched_at FROM street_areas WHERE trip_id = ?',
        [tripId],
      );
      if (!row) return null;
      try {
        return {
          bbox: [row.west, row.south, row.east, row.north],
          streets: JSON.parse(row.streets) as Street[],
          fetchedAt: row.fetched_at,
        };
      } catch {
        return null;
      }
    },

    isStale(area: StreetArea): boolean {
      return (now().getTime() - new Date(area.fetchedAt).getTime()) / 86_400_000 > STREETS_MAX_AGE_DAYS;
    },

    async saveArea(tripId: number, bbox: BBox, streets: Street[]): Promise<void> {
      const [w, s, e, n] = bbox;
      await db.runAsync(
        `INSERT INTO street_areas (trip_id, west, south, east, north, streets, fetched_at) VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(trip_id) DO UPDATE SET west = excluded.west, south = excluded.south, east = excluded.east,
           north = excluded.north, streets = excluded.streets, fetched_at = excluded.fetched_at`,
        [tripId, w, s, e, n, JSON.stringify(streets), now().toISOString()],
      );
    },

    /** Regista ruas exploradas; a data da primeira passagem não é sobrescrita. */
    async markExplored(tripId: number, streets: { wayId: number; name: string | null }[]): Promise<void> {
      if (!streets.length) return;
      const ts = now().toISOString();
      await db.withTransactionAsync(async () => {
        for (const s of streets) {
          await db.runAsync(
            'INSERT OR IGNORE INTO explored_streets (trip_id, way_id, name, first_seen) VALUES (?, ?, ?, ?)',
            [tripId, s.wayId, s.name, ts],
          );
        }
      });
    },

    async exploredWayIds(tripId: number): Promise<Set<number>> {
      const rows = await db.getAllAsync<{ way_id: number }>('SELECT way_id FROM explored_streets WHERE trip_id = ?', [tripId]);
      return new Set(rows.map((r) => r.way_id));
    },

    /** Ao apagar os percursos, as ruas exploradas também deixam de contar. */
    async clearExplored(tripId: number | null): Promise<void> {
      if (tripId === null) await db.runAsync('DELETE FROM explored_streets', []);
      else await db.runAsync('DELETE FROM explored_streets WHERE trip_id = ?', [tripId]);
    },
  };
}

export type StreetsRepo = ReturnType<typeof createStreetsRepo>;
