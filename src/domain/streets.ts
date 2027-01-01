import { distanceMeters } from './geo';
import type { TrackPoint } from './tracking';
import type { Coordinates } from './types';

/**
 * Ruas exploradas (lógica pura): o percurso GPS é "encaixado" nas ruas reais do OpenStreetMap.
 * Cada rua é dividida em troços curtos; um troço conta como explorado quando o percurso passou
 * a menos de MATCH_RADIUS_M do seu centro. Assim o sombreado segue a rua verdadeira
 * e dá para calcular a percentagem da zona já percorrida.
 */

export interface Street {
  /** Identificador da via no OpenStreetMap (way id). */
  wayId: number;
  name: string | null;
  highway: string;
  /** Linha da rua: [longitude, latitude][]. */
  geometry: [number, number][];
}

export interface StreetPiece {
  wayId: number;
  coords: [number, number][];
  mid: Coordinates;
  lengthM: number;
}

/** Caixa [oeste, sul, este, norte]. */
export type BBox = [number, number, number, number];

export const PIECE_M = 25;
export const MATCH_RADIUS_M = 20;
/** A zona da viagem não passa disto de lado (limita os dados a descarregar). */
export const MAX_AREA_SIDE_M = 3500;
export const AREA_PADDING_M = 400;

const M_PER_DEG_LAT = 111_320;
const mPerDegLon = (lat: number) => M_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180);

/**
 * Zona da viagem: a caixa que contém os pontos (pontos de interesse, alojamentos, percurso),
 * com margem, limitada a MAX_AREA_SIDE_M de lado à volta do centro.
 */
export function tripArea(points: Coordinates[]): BBox | null {
  if (!points.length) return null;
  let [w, s, e, n] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of points) {
    w = Math.min(w, p.longitude);
    e = Math.max(e, p.longitude);
    s = Math.min(s, p.latitude);
    n = Math.max(n, p.latitude);
  }
  const lat = (s + n) / 2;
  const padLat = AREA_PADDING_M / M_PER_DEG_LAT;
  const padLon = AREA_PADDING_M / mPerDegLon(lat);
  [w, s, e, n] = [w - padLon, s - padLat, e + padLon, n + padLat];
  const maxLat = MAX_AREA_SIDE_M / M_PER_DEG_LAT;
  const maxLon = MAX_AREA_SIDE_M / mPerDegLon(lat);
  const cLon = (w + e) / 2;
  const cLat = (s + n) / 2;
  if (e - w > maxLon) [w, e] = [cLon - maxLon / 2, cLon + maxLon / 2];
  if (n - s > maxLat) [s, n] = [cLat - maxLat / 2, cLat + maxLat / 2];
  return [round6(w), round6(s), round6(e), round6(n)];
}

/** Divide cada rua em troços de ~PIECE_M metros (os troços seguem as curvas da rua). */
export function splitIntoPieces(streets: Street[], pieceM = PIECE_M): StreetPiece[] {
  const pieces: StreetPiece[] = [];
  for (const st of streets) {
    let current: [number, number][] = [st.geometry[0]];
    let acc = 0;
    for (let i = 1; i < st.geometry.length; i++) {
      let a = st.geometry[i - 1];
      const b = st.geometry[i];
      let segLen = dist(a, b);
      // Segmentos longos são cortados em partes de pieceM.
      while (acc + segLen >= pieceM && segLen > 0) {
        const t = (pieceM - acc) / segLen;
        const cut: [number, number] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        current.push(cut);
        pieces.push(makePiece(st.wayId, current));
        current = [cut];
        segLen -= pieceM - acc;
        a = cut;
        acc = 0;
      }
      acc += segLen;
      current.push(b);
    }
    if (current.length >= 2 && acc > 1) pieces.push(makePiece(st.wayId, current));
  }
  return pieces;
}

/**
 * Índices dos troços explorados. Usa uma grelha de células (~MATCH_RADIUS_M) com os pontos
 * do percurso para não comparar cada troço com todos os pontos.
 */
export function matchExplored(pieces: StreetPiece[], points: TrackPoint[], radiusM = MATCH_RADIUS_M): Set<number> {
  const explored = new Set<number>();
  if (!points.length || !pieces.length) return explored;
  const lat0 = points[0].latitude;
  const cellLat = radiusM / M_PER_DEG_LAT;
  const cellLon = radiusM / mPerDegLon(lat0);
  const key = (lat: number, lon: number) => `${Math.floor(lat / cellLat)}:${Math.floor(lon / cellLon)}`;
  const grid = new Map<string, TrackPoint[]>();
  for (const p of points) {
    const k = key(p.latitude, p.longitude);
    const list = grid.get(k);
    if (list) list.push(p);
    else grid.set(k, [p]);
  }
  pieces.forEach((piece, i) => {
    const cy = Math.floor(piece.mid.latitude / cellLat);
    const cx = Math.floor(piece.mid.longitude / cellLon);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const near = grid.get(`${cy + dy}:${cx + dx}`);
        if (near?.some((p) => distanceMeters(p, piece.mid) <= radiusM)) {
          explored.add(i);
          return;
        }
      }
    }
  });
  return explored;
}

export interface ExplorationStats {
  totalM: number;
  exploredM: number;
  /** 0..100, com uma casa decimal. */
  percent: number;
  streetsTotal: number;
  streetsExplored: number;
}

export function explorationStats(pieces: StreetPiece[], explored: Set<number>): ExplorationStats {
  let totalM = 0;
  let exploredM = 0;
  const ways = new Set<number>();
  const exploredWays = new Set<number>();
  pieces.forEach((p, i) => {
    totalM += p.lengthM;
    ways.add(p.wayId);
    if (explored.has(i)) {
      exploredM += p.lengthM;
      exploredWays.add(p.wayId);
    }
  });
  return {
    totalM,
    exploredM,
    percent: totalM ? Math.round((exploredM / totalM) * 1000) / 10 : 0,
    streetsTotal: ways.size,
    streetsExplored: exploredWays.size,
  };
}

function makePiece(wayId: number, coords: [number, number][]): StreetPiece {
  let lengthM = 0;
  for (let i = 1; i < coords.length; i++) lengthM += dist(coords[i - 1], coords[i]);
  // Centro: ponto a meio do comprimento.
  let half = lengthM / 2;
  let mid: Coordinates = { longitude: coords[0][0], latitude: coords[0][1] };
  for (let i = 1; i < coords.length; i++) {
    const d = dist(coords[i - 1], coords[i]);
    if (half <= d && d > 0) {
      const t = half / d;
      mid = {
        longitude: coords[i - 1][0] + (coords[i][0] - coords[i - 1][0]) * t,
        latitude: coords[i - 1][1] + (coords[i][1] - coords[i - 1][1]) * t,
      };
      break;
    }
    half -= d;
  }
  return { wayId, coords, mid, lengthM };
}

const dist = (a: [number, number], b: [number, number]) =>
  distanceMeters({ longitude: a[0], latitude: a[1] }, { longitude: b[0], latitude: b[1] });

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;
