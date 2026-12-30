import type { TrackPoint } from '../../domain/tracking';
import type { Db } from '../types';

/** Sessão de exploração em curso (guardada nas definições para a tarefa em segundo plano a encontrar). */
export interface ActiveSession {
  sessionId: number;
  tripId: number;
}

const ACTIVE_KEY = 'trackingActive';

interface PointRow {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  recorded_at: number;
}

const toPoint = (r: PointRow): TrackPoint => ({
  latitude: r.latitude,
  longitude: r.longitude,
  accuracy: r.accuracy,
  timestamp: r.recorded_at,
});

export function createTracksRepo(db: Db, now: () => string = () => new Date().toISOString()) {
  return {
    async getActive(): Promise<ActiveSession | null> {
      const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', [ACTIVE_KEY]);
      if (!row) return null;
      try {
        const v = JSON.parse(row.value) as ActiveSession;
        return typeof v.sessionId === 'number' && typeof v.tripId === 'number' ? v : null;
      } catch {
        return null;
      }
    },

    /** Começa uma sessão para a viagem e marca-a como ativa. */
    async startSession(tripId: number): Promise<ActiveSession> {
      let session: ActiveSession | null = null;
      await db.withTransactionAsync(async () => {
        const res = await db.runAsync('INSERT INTO track_sessions (trip_id, started_at) VALUES (?, ?)', [tripId, now()]);
        session = { sessionId: res.lastInsertRowId, tripId };
        await db.runAsync(
          'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
          [ACTIVE_KEY, JSON.stringify(session)],
        );
      });
      return session!;
    },

    /** Termina a sessão ativa (se houver). */
    async endActive(): Promise<void> {
      const active = await this.getActive();
      await db.withTransactionAsync(async () => {
        if (active) {
          await db.runAsync('UPDATE track_sessions SET ended_at = ? WHERE id = ? AND ended_at IS NULL', [now(), active.sessionId]);
        }
        await db.runAsync('DELETE FROM settings WHERE key = ?', [ACTIVE_KEY]);
      });
    },

    async lastPoint(sessionId: number): Promise<TrackPoint | null> {
      const row = await db.getFirstAsync<PointRow>(
        'SELECT latitude, longitude, accuracy, recorded_at FROM track_points WHERE session_id = ? ORDER BY recorded_at DESC LIMIT 1',
        [sessionId],
      );
      return row ? toPoint(row) : null;
    },

    async addPoints(session: ActiveSession, points: TrackPoint[]): Promise<void> {
      if (!points.length) return;
      await db.withTransactionAsync(async () => {
        for (const p of points) {
          await db.runAsync(
            'INSERT INTO track_points (session_id, trip_id, latitude, longitude, accuracy, recorded_at) VALUES (?, ?, ?, ?, ?, ?)',
            [session.sessionId, session.tripId, p.latitude, p.longitude, p.accuracy, p.timestamp],
          );
        }
      });
    },

    /** Todos os pontos da viagem, por ordem; cada sessão começa um percurso novo. */
    async pointsBySession(tripId: number): Promise<TrackPoint[][]> {
      const rows = await db.getAllAsync<PointRow & { session_id: number }>(
        `SELECT session_id, latitude, longitude, accuracy, recorded_at
         FROM track_points WHERE trip_id = ? ORDER BY session_id, recorded_at`,
        [tripId],
      );
      const sessions = new Map<number, TrackPoint[]>();
      for (const r of rows) {
        if (!sessions.has(r.session_id)) sessions.set(r.session_id, []);
        sessions.get(r.session_id)!.push(toPoint(r));
      }
      return [...sessions.values()];
    },

    async deleteForTrip(tripId: number): Promise<void> {
      const active = await this.getActive();
      await db.runAsync(
        'DELETE FROM track_sessions WHERE trip_id = ? AND id IS NOT ?',
        [tripId, active?.tripId === tripId ? active.sessionId : null],
      );
      await db.runAsync('DELETE FROM track_points WHERE trip_id = ?', [tripId]);
    },

    async deleteAll(): Promise<void> {
      const active = await this.getActive();
      await db.runAsync('DELETE FROM track_points', []);
      await db.runAsync('DELETE FROM track_sessions WHERE id IS NOT ?', [active?.sessionId ?? null]);
    },
  };
}

export type TracksRepo = ReturnType<typeof createTracksRepo>;
