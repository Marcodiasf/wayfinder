import * as Location from 'expo-location';

import type { TracksRepo } from '@/db/repositories/tracks';

import { TRACKING_TASK } from './backgroundTask';

export type StartResult = 'started' | 'denied-foreground' | 'denied-background' | 'unavailable';

/**
 * Começa a registar o percurso da viagem. A autorização "sempre" só é pedida aqui,
 * quando o utilizador ativa a exploração (ver SPEC, secção 6).
 */
export async function startTracking(
  tripId: number,
  tracks: TracksRepo,
  notification: { title: string; body: string },
): Promise<StartResult> {
  if (!(await Location.isBackgroundLocationAvailableAsync())) return 'unavailable';
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') return 'denied-foreground';
  const bg = await Location.requestBackgroundPermissionsAsync();
  if (bg.status !== 'granted') return 'denied-background';

  // Só uma exploração de cada vez.
  if (await Location.hasStartedLocationUpdatesAsync(TRACKING_TASK)) await stopTracking(tracks);
  await tracks.startSession(tripId);

  await Location.startLocationUpdatesAsync(TRACKING_TASK, {
    accuracy: Location.Accuracy.High,
    // Bateria: só recebe posições quando há deslocação; parado, não gasta.
    distanceInterval: 10,
    timeInterval: 5000,
    deferredUpdatesInterval: 15000,
    pausesUpdatesAutomatically: true,
    activityType: Location.LocationActivityType.Fitness,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: notification.title,
      notificationBody: notification.body,
      notificationColor: '#0E7C86',
      killServiceOnDestroy: false,
    },
  });
  return 'started';
}

export async function stopTracking(tracks: TracksRepo): Promise<void> {
  if (await Location.hasStartedLocationUpdatesAsync(TRACKING_TASK)) {
    await Location.stopLocationUpdatesAsync(TRACKING_TASK);
  }
  await tracks.endActive();
}

/** Corrige estados desencontrados (por exemplo, o sistema parou o serviço). */
export async function isTrackingRunning(tracks: TracksRepo): Promise<boolean> {
  const [started, active] = await Promise.all([Location.hasStartedLocationUpdatesAsync(TRACKING_TASK), tracks.getActive()]);
  if (active && !started) await tracks.endActive();
  return started && !!active;
}
