import type { Lodging, LodgingInput } from '../../domain/types';
import type { Db } from '../types';

interface LodgingRow {
  id: number;
  trip_id: number;
  name: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  from_day: number;
  to_day: number;
  created_at: string;
  updated_at: string;
}

const toLodging = (r: LodgingRow): Lodging => ({
  id: r.id,
  tripId: r.trip_id,
  name: r.name,
  address: r.address,
  coordinates:
    r.latitude !== null && r.longitude !== null ? { latitude: r.latitude, longitude: r.longitude } : null,
  fromDay: r.from_day,
  toDay: r.to_day,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const emptyToNull = (s: string | null) => (s && s.trim() ? s.trim() : null);

export function createLodgingsRepo(db: Db, now: () => string = () => new Date().toISOString()) {
  return {
    async listByTrip(tripId: number): Promise<Lodging[]> {
      const rows = await db.getAllAsync<LodgingRow>(
        'SELECT * FROM lodgings WHERE trip_id = ? ORDER BY from_day, id',
        [tripId],
      );
      return rows.map(toLodging);
    },

    async get(id: number): Promise<Lodging | null> {
      const row = await db.getFirstAsync<LodgingRow>('SELECT * FROM lodgings WHERE id = ?', [id]);
      return row ? toLodging(row) : null;
    },

    async create(tripId: number, input: LodgingInput): Promise<number> {
      const ts = now();
      const res = await db.runAsync(
        `INSERT INTO lodgings (trip_id, name, address, latitude, longitude, from_day, to_day, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          tripId,
          input.name.trim(),
          emptyToNull(input.address),
          input.coordinates?.latitude ?? null,
          input.coordinates?.longitude ?? null,
          input.fromDay,
          input.toDay,
          ts,
          ts,
        ],
      );
      return res.lastInsertRowId;
    },

    async update(id: number, input: LodgingInput): Promise<void> {
      await db.runAsync(
        `UPDATE lodgings SET name = ?, address = ?, latitude = ?, longitude = ?, from_day = ?, to_day = ?,
           updated_at = ?
         WHERE id = ?`,
        [
          input.name.trim(),
          emptyToNull(input.address),
          input.coordinates?.latitude ?? null,
          input.coordinates?.longitude ?? null,
          input.fromDay,
          input.toDay,
          now(),
          id,
        ],
      );
    },

    async remove(id: number): Promise<void> {
      await db.runAsync('DELETE FROM lodgings WHERE id = ?', [id]);
    },
  };
}

/** Alojamento que serve de base para um dia (o primeiro que cobre esse dia). */
export function lodgingForDay(lodgings: Lodging[], day: number): Lodging | null {
  return lodgings.find((l) => day >= l.fromDay && day <= l.toDay) ?? null;
}

/** Dias (1..days) que não têm alojamento atribuído. */
export function daysWithoutLodging(lodgings: Lodging[], days: number): number[] {
  const missing: number[] = [];
  for (let d = 1; d <= days; d++) if (!lodgingForDay(lodgings, d)) missing.push(d);
  return missing;
}

/** Dias cobertos por mais do que um alojamento. */
export function overlappingDays(lodgings: Lodging[], days: number): number[] {
  const result: number[] = [];
  for (let d = 1; d <= days; d++) {
    if (lodgings.filter((l) => d >= l.fromDay && d <= l.toDay).length > 1) result.push(d);
  }
  return result;
}

export type LodgingsRepo = ReturnType<typeof createLodgingsRepo>;
