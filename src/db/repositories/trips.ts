import type { Trip, TripInput, TripSummary } from '../../domain/types';
import type { Db } from '../types';

interface TripRow {
  id: number;
  name: string;
  origin: string;
  destination: string;
  days: number;
  start_date: string | null;
  created_at: string;
  updated_at: string;
}

interface TripSummaryRow extends TripRow {
  poi_count: number;
  visited_count: number;
  lodging_count: number;
}

const toTrip = (r: TripRow): Trip => ({
  id: r.id,
  name: r.name,
  origin: r.origin,
  destination: r.destination,
  days: r.days,
  startDate: r.start_date,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export function createTripsRepo(db: Db, now: () => string = () => new Date().toISOString()) {
  return {
    async list(): Promise<TripSummary[]> {
      const rows = await db.getAllAsync<TripSummaryRow>(
        `SELECT t.*,
           (SELECT COUNT(*) FROM pois p WHERE p.trip_id = t.id)                    AS poi_count,
           (SELECT COUNT(*) FROM pois p WHERE p.trip_id = t.id AND p.visited = 1)  AS visited_count,
           (SELECT COUNT(*) FROM lodgings l WHERE l.trip_id = t.id)                AS lodging_count
         FROM trips t
         ORDER BY COALESCE(t.start_date, '9999-12-31') ASC, t.created_at DESC`,
        [],
      );
      return rows.map((r) => ({
        ...toTrip(r),
        poiCount: r.poi_count,
        visitedCount: r.visited_count,
        lodgingCount: r.lodging_count,
      }));
    },

    async get(id: number): Promise<Trip | null> {
      const row = await db.getFirstAsync<TripRow>('SELECT * FROM trips WHERE id = ?', [id]);
      return row ? toTrip(row) : null;
    },

    async create(input: TripInput): Promise<number> {
      const ts = now();
      const res = await db.runAsync(
        `INSERT INTO trips (name, origin, destination, days, start_date, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [input.name.trim(), input.origin.trim(), input.destination.trim(), input.days, input.startDate, ts, ts],
      );
      return res.lastInsertRowId;
    },

    /**
     * Atualiza a viagem. Se o número de dias diminuir, os pontos fixados em dias que deixaram
     * de existir ficam sem dia fixado e os alojamentos são ajustados ao novo intervalo.
     */
    async update(id: number, input: TripInput): Promise<void> {
      const ts = now();
      await db.withTransactionAsync(async () => {
        await db.runAsync(
          `UPDATE trips SET name = ?, origin = ?, destination = ?, days = ?, start_date = ?, updated_at = ?
           WHERE id = ?`,
          [input.name.trim(), input.origin.trim(), input.destination.trim(), input.days, input.startDate, ts, id],
        );
        await db.runAsync(
          'UPDATE pois SET pinned_day = NULL, updated_at = ? WHERE trip_id = ? AND pinned_day > ?',
          [ts, id, input.days],
        );
        await db.runAsync(
          `UPDATE lodgings SET
             from_day = MIN(from_day, ?),
             to_day = MIN(to_day, ?),
             updated_at = ?
           WHERE trip_id = ? AND to_day > ?`,
          [input.days, input.days, ts, id, input.days],
        );
      });
    },

    async remove(id: number): Promise<void> {
      await db.runAsync('DELETE FROM trips WHERE id = ?', [id]);
    },
  };
}

export type TripsRepo = ReturnType<typeof createTripsRepo>;
