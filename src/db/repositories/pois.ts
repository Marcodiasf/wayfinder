import { isCategoryId } from '../../domain/categories';
import type { Poi, PoiInput } from '../../domain/types';
import type { Db } from '../types';

interface PoiRow {
  id: number;
  trip_id: number;
  name: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  category: string;
  favorite: number;
  visited: number;
  visited_at: string | null;
  pinned_day: number | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

const toPoi = (r: PoiRow): Poi => ({
  id: r.id,
  tripId: r.trip_id,
  name: r.name,
  address: r.address,
  coordinates:
    r.latitude !== null && r.longitude !== null ? { latitude: r.latitude, longitude: r.longitude } : null,
  category: isCategoryId(r.category) ? r.category : 'other',
  favorite: r.favorite === 1,
  visited: r.visited === 1,
  visitedAt: r.visited_at,
  pinnedDay: r.pinned_day,
  notes: r.notes,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const emptyToNull = (s: string | null) => (s && s.trim() ? s.trim() : null);

export function createPoisRepo(db: Db, now: () => string = () => new Date().toISOString()) {
  return {
    async listByTrip(tripId: number): Promise<Poi[]> {
      const rows = await db.getAllAsync<PoiRow>('SELECT * FROM pois WHERE trip_id = ? ORDER BY id', [tripId]);
      return rows.map(toPoi);
    },

    async get(id: number): Promise<Poi | null> {
      const row = await db.getFirstAsync<PoiRow>('SELECT * FROM pois WHERE id = ?', [id]);
      return row ? toPoi(row) : null;
    },

    async create(tripId: number, input: PoiInput): Promise<number> {
      const ts = now();
      const res = await db.runAsync(
        `INSERT INTO pois (trip_id, name, address, latitude, longitude, category, favorite, visited,
                           visited_at, pinned_day, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          tripId,
          input.name.trim(),
          emptyToNull(input.address),
          input.coordinates?.latitude ?? null,
          input.coordinates?.longitude ?? null,
          input.category,
          input.favorite ? 1 : 0,
          input.visited ? 1 : 0,
          input.visited ? ts : null,
          input.pinnedDay,
          emptyToNull(input.notes),
          ts,
          ts,
        ],
      );
      return res.lastInsertRowId;
    },

    async update(id: number, input: PoiInput): Promise<void> {
      const ts = now();
      await db.runAsync(
        `UPDATE pois SET name = ?, address = ?, latitude = ?, longitude = ?, category = ?, favorite = ?,
           visited = ?,
           visited_at = CASE WHEN ? = 1 THEN COALESCE(visited_at, ?) ELSE NULL END,
           pinned_day = ?, notes = ?, updated_at = ?
         WHERE id = ?`,
        [
          input.name.trim(),
          emptyToNull(input.address),
          input.coordinates?.latitude ?? null,
          input.coordinates?.longitude ?? null,
          input.category,
          input.favorite ? 1 : 0,
          input.visited ? 1 : 0,
          input.visited ? 1 : 0,
          ts,
          input.pinnedDay,
          emptyToNull(input.notes),
          ts,
          id,
        ],
      );
    },

    async setFavorite(id: number, favorite: boolean): Promise<void> {
      await db.runAsync('UPDATE pois SET favorite = ?, updated_at = ? WHERE id = ?', [favorite ? 1 : 0, now(), id]);
    },

    /** Marca/desmarca como visitado. Guarda a data da primeira marcação (útil para a Fase 5). */
    async setVisited(id: number, visited: boolean): Promise<void> {
      const ts = now();
      await db.runAsync(
        `UPDATE pois SET visited = ?,
           visited_at = CASE WHEN ? = 1 THEN COALESCE(visited_at, ?) ELSE NULL END,
           updated_at = ?
         WHERE id = ?`,
        [visited ? 1 : 0, visited ? 1 : 0, ts, ts, id],
      );
    },

    /** Fixa o ponto a um dia do roteiro (null deixa a app decidir). */
    async setPinnedDay(id: number, day: number | null): Promise<void> {
      await db.runAsync('UPDATE pois SET pinned_day = ?, updated_at = ? WHERE id = ?', [day, now(), id]);
    },

    /** Total de pontos visitados em todas as viagens (para as medalhas). */
    async countVisited(): Promise<number> {
      const row = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM pois WHERE visited = 1', []);
      return row?.n ?? 0;
    },

    async remove(id: number): Promise<void> {
      await db.runAsync('DELETE FROM pois WHERE id = ?', [id]);
    },
  };
}

export type PoisRepo = ReturnType<typeof createPoisRepo>;
