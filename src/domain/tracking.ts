import { distanceMeters } from './geo';
import type { Coordinates, Poi } from './types';

/**
 * Exploração em tempo real (lógica pura): filtrar leituras de GPS, juntar o percurso em
 * troços contínuos para o desenhar no mapa e calcular a distância explorada.
 */

export interface TrackPoint {
  latitude: number;
  longitude: number;
  /** Precisão estimada em metros (null se o sistema não a indicar). */
  accuracy: number | null;
  /** Milissegundos desde 1970 (como `Location.timestamp`). */
  timestamp: number;
}

/** Leituras com erro maior do que isto são ignoradas (ruas estreitas, interiores). */
export const MAX_ACCURACY_M = 35;
/** Não guarda pontos a menos disto do anterior (parado ou a andar muito devagar). */
export const MIN_STEP_M = 8;
/** Acima disto, entre dois pontos, considera-se transporte motorizado e não rua percorrida. */
export const MAX_WALK_SPEED_MS = 9; // ~32 km/h (bicicleta rápida)
/** Intervalos ou saltos maiores cortam o percurso em troços separados. */
export const MAX_GAP_S = 180;
export const MAX_JUMP_M = 150;

/**
 * Escolhe, das leituras novas, as que valem a pena guardar: precisão suficiente,
 * afastadas o bastante da última guardada e por ordem cronológica.
 */
export function selectPointsToStore(last: TrackPoint | null, incoming: TrackPoint[]): TrackPoint[] {
  const result: TrackPoint[] = [];
  let prev = last;
  for (const p of [...incoming].sort((a, b) => a.timestamp - b.timestamp)) {
    if (p.accuracy !== null && p.accuracy > MAX_ACCURACY_M) continue;
    if (prev) {
      if (p.timestamp <= prev.timestamp) continue;
      if (distanceMeters(prev, p) < MIN_STEP_M) continue;
    }
    result.push(p);
    prev = p;
  }
  return result;
}

/**
 * Junta os pontos em troços contínuos ([longitude, latitude][]) para desenhar no mapa.
 * Corta quando há uma pausa longa, um salto grande (GPS perdido) ou velocidade de carro.
 */
export function buildSegments(points: TrackPoint[]): [number, number][][] {
  const segments: [number, number][][] = [];
  let current: [number, number][] = [];
  let prev: TrackPoint | null = null;
  for (const p of points) {
    if (prev) {
      const dt = (p.timestamp - prev.timestamp) / 1000;
      const d = distanceMeters(prev, p);
      const tooFast = dt > 0 && d / dt > MAX_WALK_SPEED_MS;
      if (dt > MAX_GAP_S || d > MAX_JUMP_M || tooFast) {
        if (current.length >= 2) segments.push(current);
        current = [];
      }
    }
    current.push([p.longitude, p.latitude]);
    prev = p;
  }
  if (current.length >= 2) segments.push(current);
  return segments;
}

/** Distância percorrida a pé ou de bicicleta (soma dos troços), em metros. */
export function exploredDistanceMeters(segments: [number, number][][]): number {
  let total = 0;
  for (const seg of segments) {
    for (let i = 1; i < seg.length; i++) {
      total += distanceMeters(
        { longitude: seg[i - 1][0], latitude: seg[i - 1][1] },
        { longitude: seg[i][0], latitude: seg[i][1] },
      );
    }
  }
  return total;
}

/** Pontos de interesse por visitar que ficam a menos de `radiusM` de alguma das posições. */
export function poisReached(pois: Poi[], positions: Coordinates[], radiusM: number): number[] {
  return pois
    .filter((p) => !p.visited && p.coordinates)
    .filter((p) => positions.some((pos) => distanceMeters(pos, p.coordinates!) <= radiusM))
    .map((p) => p.id);
}
