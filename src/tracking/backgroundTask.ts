import type { LocationObject } from 'expo-location';
import * as Location from 'expo-location';
import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import * as TaskManager from 'expo-task-manager';

import { migrate } from '@/db/migrations';
import { createPoisRepo } from '@/db/repositories/pois';
import { createSettingsRepo, DEFAULT_AUTO_VISIT_RADIUS_M } from '@/db/repositories/settings';
import { createTracksRepo } from '@/db/repositories/tracks';
import { poisReached, selectPointsToStore, type TrackPoint } from '@/domain/tracking';

/**
 * Tarefa que recebe as posições GPS em segundo plano (com o ecrã desligado ou a app fechada)
 * e as guarda na base local. Tem de ser definida quando o código da app é carregado,
 * por isso este ficheiro é importado no topo de `app/_layout.tsx`.
 */
export const TRACKING_TASK = 'wayfinder-tracking';

let dbPromise: Promise<SQLiteDatabase> | null = null;
function taskDb(): Promise<SQLiteDatabase> {
  // A tarefa pode correr sem a interface aberta: abre a sua própria ligação.
  dbPromise ??= openDatabaseAsync('wayfinder.db').then(async (db) => {
    await migrate(db);
    return db;
  });
  return dbPromise;
}

TaskManager.defineTask<{ locations: LocationObject[] }>(TRACKING_TASK, async ({ data, error }) => {
  if (error) {
    console.warn('[exploração] erro na tarefa', error.message);
    return;
  }
  const locations = data?.locations ?? [];
  if (!locations.length) return;

  try {
    const db = await taskDb();
    const tracks = createTracksRepo(db);
    const active = await tracks.getActive();
    if (!active) {
      // Ficou a correr sem sessão (por exemplo, depois de apagar os dados): pára.
      await Location.stopLocationUpdatesAsync(TRACKING_TASK).catch(() => undefined);
      return;
    }

    const incoming: TrackPoint[] = locations.map((l) => ({
      latitude: l.coords.latitude,
      longitude: l.coords.longitude,
      accuracy: l.coords.accuracy ?? null,
      timestamp: l.timestamp,
    }));
    const toStore = selectPointsToStore(await tracks.lastPoint(active.sessionId), incoming);
    await tracks.addPoints(active, toStore);

    // Marcação automática de visitados (opcional, nas definições).
    const settings = await createSettingsRepo(db).load({
      language: 'en',
      units: 'metric',
      autoVisitRadiusM: DEFAULT_AUTO_VISIT_RADIUS_M,
      autoVisitEnabled: true,
    });
    if (settings.autoVisitEnabled && toStore.length) {
      const pois = createPoisRepo(db);
      const reached = poisReached(await pois.listByTrip(active.tripId), toStore, settings.autoVisitRadiusM);
      for (const id of reached) await pois.setVisited(id, true);
    }
  } catch (e) {
    console.warn('[exploração] não foi possível guardar o percurso', e instanceof Error ? e.message : String(e));
  }
});
