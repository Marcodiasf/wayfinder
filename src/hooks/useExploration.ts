import * as Location from 'expo-location';
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Linking } from 'react-native';

import { useRepos } from '@/db/useRepos';
import { buildSegments, exploredDistanceMeters, type TrackPoint } from '@/domain/tracking';
import { isTrackingRunning, startTracking, stopTracking } from '@/tracking/controller';

const REFRESH_MS = 5000;

/**
 * Estado da exploração de uma viagem: se está a registar, os troços já percorridos
 * (atualizados a cada 5 s enquanto o ecrã está visível) e as ações começar/parar.
 */
export function useExploration(tripId: number) {
  const { t } = useTranslation();
  const repos = useRepos();
  const [sessions, setSessions] = useState<TrackPoint[][]>([]);
  const [activeTripId, setActiveTripId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const running = await isTrackingRunning(repos.tracks);
      const active = running ? await repos.tracks.getActive() : null;
      setActiveTripId(active?.tripId ?? null);
      setSessions(await repos.tracks.pointsBySession(tripId));
    } catch (e) {
      console.warn('[exploração]', e instanceof Error ? e.message : String(e));
    }
  }, [repos, tripId]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
      const timer = setInterval(() => void refresh(), REFRESH_MS);
      return () => clearInterval(timer);
    }, [refresh]),
  );

  const segments = useMemo(() => sessions.flatMap(buildSegments), [sessions]);
  const distanceM = useMemo(() => exploredDistanceMeters(segments), [segments]);
  const isActiveHere = activeTripId === tripId;

  const confirm = (title: string, message: string, ok: string) =>
    new Promise<boolean>((resolve) =>
      Alert.alert(title, message, [
        { text: t('common.cancel'), style: 'cancel', onPress: () => resolve(false) },
        { text: ok, onPress: () => resolve(true) },
      ], { cancelable: true, onDismiss: () => resolve(false) }),
    );

  const start = async () => {
    if (busy) return;
    setBusy(true);
    try {
      // Aviso claro antes do pedido de autorização (exigido pela Google Play para localização em segundo plano).
      const bg = await Location.getBackgroundPermissionsAsync();
      if (bg.status !== 'granted') {
        const ok = await confirm(t('explore.disclosureTitle'), t('explore.disclosureBody'), t('explore.disclosureContinue'));
        if (!ok) return;
      }
      if (activeTripId !== null && activeTripId !== tripId) {
        const ok = await confirm(t('explore.switchTitle'), t('explore.switchBody'), t('explore.start'));
        if (!ok) return;
      }
      const result = await startTracking(tripId, repos.tracks, {
        title: t('explore.notificationTitle'),
        body: t('explore.notificationBody'),
      });
      if (result === 'denied-background' || result === 'denied-foreground') {
        Alert.alert(t('explore.deniedTitle'), t('explore.deniedBody'), [
          { text: t('common.cancel'), style: 'cancel' },
          { text: t('explore.openSettings'), onPress: () => void Linking.openSettings() },
        ]);
      } else if (result === 'unavailable') {
        Alert.alert(t('explore.deniedTitle'), t('explore.unavailable'));
      }
    } catch (e) {
      console.warn('[exploração]', e instanceof Error ? e.message : String(e));
      Alert.alert(t('explore.deniedTitle'), t('errors.generic'));
    } finally {
      setBusy(false);
      await refresh();
    }
  };

  const stop = async () => {
    setBusy(true);
    try {
      await stopTracking(repos.tracks);
    } finally {
      setBusy(false);
      await refresh();
    }
  };

  const clear = async () => {
    const ok = await confirm(t('explore.clearTitle'), t('explore.clearBody'), t('common.delete'));
    if (!ok) return;
    await repos.tracks.deleteForTrip(tripId);
    await refresh();
  };

  return { segments, distanceM, isActiveHere, otherTripActive: activeTripId !== null && !isActiveHere, busy, start, stop, clear, refresh };
}
