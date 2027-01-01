import * as Location from 'expo-location';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Linking } from 'react-native';

import { useRepos } from '@/db/useRepos';
import {
  explorationStats,
  matchExplored,
  splitIntoPieces,
  tripArea,
  type BBox,
  type ExplorationStats,
} from '@/domain/streets';
import { buildSegments, exploredDistanceMeters, type TrackPoint } from '@/domain/tracking';
import type { Coordinates } from '@/domain/types';
import type { StreetArea } from '@/db/repositories/streets';
import { fetchStreets } from '@/services/streets';
import { isTrackingRunning, startTracking, stopTracking } from '@/tracking/controller';

const REFRESH_MS = 5000;

export type AreaStatus = 'none' | 'loading' | 'ready' | 'error';

/**
 * Estado da exploração de uma viagem: se está a registar, os troços já percorridos
 * (atualizados a cada 5 s enquanto o ecrã está visível), as ruas reais exploradas
 * e a percentagem da zona, e as ações começar/parar/apagar.
 * `areaPoints`: pontos de interesse e alojamentos localizados, que definem a zona da viagem.
 */
export function useExploration(tripId: number, areaPoints: Coordinates[] = []) {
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

  /* ---------- Ruas reais da zona (OpenStreetMap) ---------- */

  const [area, setArea] = useState<StreetArea | null>(null);
  const [areaStatus, setAreaStatus] = useState<AreaStatus>('none');
  const fetchTried = useRef(false);
  const allPoints = useMemo(() => sessions.flat(), [sessions]);
  // Resumo dos pontos, para só recalcular quando há pontos novos (o refresh de 5 s cria arrays novos).
  const pointsKey = `${allPoints.length}:${allPoints[allPoints.length - 1]?.timestamp ?? 0}`;
  const areaKey = areaPoints.map((p) => `${p.latitude.toFixed(4)},${p.longitude.toFixed(4)}`).join(';');

  const loadArea = useCallback(
    async (force: boolean) => {
      const stored = await repos.streets.getArea(tripId);
      if (stored) setArea(stored);
      const wanted: BBox | null = tripArea([...areaPoints, ...allPoints]);
      const covers =
        stored && wanted && stored.bbox[0] <= wanted[0] && stored.bbox[1] <= wanted[1] && stored.bbox[2] >= wanted[2] && stored.bbox[3] >= wanted[3];
      if (stored && covers && !repos.streets.isStale(stored) && !force) {
        setAreaStatus('ready');
        return;
      }
      if (!wanted) {
        setAreaStatus(stored ? 'ready' : 'none');
        return;
      }
      // Um pedido por abertura do ecrã, no máximo (regras de uso do Overpass).
      if (fetchTried.current && !force) {
        setAreaStatus(stored ? 'ready' : 'error');
        return;
      }
      fetchTried.current = true;
      setAreaStatus('loading');
      try {
        const streets = await fetchStreets(wanted);
        await repos.streets.saveArea(tripId, wanted, streets);
        setArea(await repos.streets.getArea(tripId));
        setAreaStatus('ready');
      } catch (e) {
        console.warn('[ruas da zona]', e instanceof Error ? e.message : String(e));
        setAreaStatus(stored ? 'ready' : 'error');
      }
    },
    // areaKey resume areaPoints; allPoints só conta para a primeira definição da zona.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [repos, tripId, areaKey, allPoints.length > 0],
  );

  useEffect(() => {
    void loadArea(false);
  }, [loadArea]);

  const pieces = useMemo(() => (area ? splitIntoPieces(area.streets) : []), [area]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const explored = useMemo(() => matchExplored(pieces, allPoints), [pieces, pointsKey]);
  const stats: ExplorationStats | null = useMemo(
    () => (area && pieces.length ? explorationStats(pieces, explored) : null),
    [area, pieces, explored],
  );
  const exploredLines = useMemo(() => [...explored].map((i) => pieces[i].coords), [explored, pieces]);

  // Guarda as ruas exploradas (identificador OSM + data da primeira passagem).
  const savedCount = useRef(0);
  useEffect(() => {
    if (!area || !stats || stats.streetsExplored <= savedCount.current) return;
    savedCount.current = stats.streetsExplored;
    const names = new Map(area.streets.map((st) => [st.wayId, st.name]));
    const ways = [...new Set([...explored].map((i) => pieces[i].wayId))].map((wayId) => ({ wayId, name: names.get(wayId) ?? null }));
    void repos.streets.markExplored(tripId, ways);
  }, [area, stats, explored, pieces, repos, tripId]);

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
    await repos.streets.clearExplored(tripId);
    savedCount.current = 0;
    await refresh();
  };

  return {
    segments,
    distanceM,
    isActiveHere,
    otherTripActive: activeTripId !== null && !isActiveHere,
    busy,
    start,
    stop,
    clear,
    refresh,
    area: area?.bbox ?? null,
    areaStatus,
    reloadArea: () => loadArea(true),
    stats,
    exploredLines,
  };
}
