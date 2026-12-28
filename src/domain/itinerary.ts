import { centroid, distanceMeters } from './geo';
import type { Coordinates, Lodging, Poi } from './types';

/**
 * Planeamento do roteiro (lógica pura, sem rede):
 *  1. Os pontos fixados ficam no seu dia.
 *  2. Os restantes pontos com localização são distribuídos pelos dias, agrupando os que estão
 *     perto uns dos outros e do alojamento de cada dia, com um número de paragens equilibrado.
 *  3. Em cada dia, as paragens são ordenadas para fazer o percurso mais curto,
 *     com início e fim no alojamento (vizinho mais próximo + melhoria 2-opt).
 *  4. Sugere-se um meio de transporte a partir das distâncias.
 * O resultado é determinístico: os mesmos dados dão sempre o mesmo roteiro.
 * As distâncias aqui são em linha reta; as rotas reais vêm de `services/routing.ts`.
 */

export const TRANSPORT_MODES = ['walking', 'cycling', 'taxi', 'car'] as const;
export type TransportMode = (typeof TRANSPORT_MODES)[number];

export function isTransportMode(v: unknown): v is TransportMode {
  return typeof v === 'string' && (TRANSPORT_MODES as readonly string[]).includes(v);
}

export interface PlannedDay {
  day: number;
  lodging: Lodging | null;
  /** Paragens com localização, pela ordem a visitar. */
  stops: Poi[];
  /** Pontos fixados neste dia mas sem localização (não entram na rota). */
  unlocated: Poi[];
  /** Pontos do percurso: alojamento → paragens → alojamento (sem alojamento: só as paragens). */
  waypoints: Coordinates[];
  /** Distância de cada troço em linha reta, em metros (waypoints.length - 1 troços). */
  legsM: number[];
  straightDistanceM: number;
  suggestedMode: TransportMode;
}

export interface Itinerary {
  days: PlannedDay[];
  /** Pontos sem localização e sem dia fixado: não é possível colocá-los no roteiro. */
  unplaced: Poi[];
}

export interface PlanInput {
  days: number;
  pois: Poi[];
  lodgings: Lodging[];
}

const K_MEANS_ITERATIONS = 10;

export function planItinerary({ days, pois, lodgings }: PlanInput): Itinerary {
  const dayNumbers = Array.from({ length: days }, (_, i) => i + 1);
  const lodgingOf = (d: number) =>
    lodgings.find((l) => d >= l.fromDay && d <= l.toDay && l.coordinates) ??
    lodgings.find((l) => d >= l.fromDay && d <= l.toDay) ??
    null;

  const sorted = [...pois].sort((a, b) => a.id - b.id);
  const located = sorted.filter((p) => p.coordinates);
  const pinned = new Map<number, Poi[]>(dayNumbers.map((d) => [d, []]));
  const unlocatedPinned = new Map<number, Poi[]>(dayNumbers.map((d) => [d, []]));
  const free: Poi[] = [];
  const unplaced: Poi[] = [];

  for (const p of sorted) {
    const validPin = p.pinnedDay !== null && p.pinnedDay >= 1 && p.pinnedDay <= days ? p.pinnedDay : null;
    if (validPin !== null) (p.coordinates ? pinned : unlocatedPinned).get(validPin)!.push(p);
    else if (p.coordinates) free.push(p);
    else unplaced.push(p);
  }

  const assigned = distribute(free, dayNumbers, pinned, (d) => lodgingOf(d)?.coordinates ?? null, located.length);

  const plannedDays = dayNumbers.map((day): PlannedDay => {
    const lodging = lodgingOf(day);
    const base = lodging?.coordinates ?? null;
    const stops = orderStops([...pinned.get(day)!, ...assigned.get(day)!], base);
    const coords = stops.map((s) => s.coordinates!);
    const waypoints = base && stops.length ? [base, ...coords, base] : coords;
    const legsM = waypoints.slice(1).map((c, i) => distanceMeters(waypoints[i], c));
    const straightDistanceM = legsM.reduce((a, b) => a + b, 0);
    return {
      day,
      lodging,
      stops,
      unlocated: unlocatedPinned.get(day)!,
      waypoints,
      legsM,
      straightDistanceM,
      suggestedMode: suggestMode(legsM),
    };
  });

  return { days: plannedDays, unplaced };
}

/* ---------- Distribuição pelos dias ---------- */

function distribute(
  free: Poi[],
  dayNumbers: number[],
  pinned: Map<number, Poi[]>,
  baseOf: (day: number) => Coordinates | null,
  totalLocated: number,
): Map<number, Poi[]> {
  const result = new Map<number, Poi[]>(dayNumbers.map((d) => [d, []]));
  if (!free.length || !dayNumbers.length) return result;

  // Capacidade por dia: paragens equilibradas, sem tirar pontos fixados.
  let cap = Math.ceil(totalLocated / dayNumbers.length);
  const room = () => dayNumbers.reduce((s, d) => s + Math.max(0, cap - pinned.get(d)!.length), 0);
  while (room() < free.length) cap++;

  // Âncora inicial de cada dia: pontos fixados, senão o alojamento.
  const anchors = new Map<number, Coordinates | null>();
  for (const d of dayNumbers) {
    const pins = pinned.get(d)!.map((p) => p.coordinates!);
    anchors.set(d, centroid(pins) ?? baseOf(d));
  }
  seedMissingAnchors(anchors, free);

  let previous = '';
  for (let iter = 0; iter < K_MEANS_ITERATIONS; iter++) {
    for (const d of dayNumbers) result.set(d, []);
    const remaining = new Map(dayNumbers.map((d) => [d, Math.max(0, cap - pinned.get(d)!.length)]));

    const cost = (p: Poi, d: number) => {
      const anchor = anchors.get(d)!;
      const base = baseOf(d);
      const c = p.coordinates!;
      // Perto do grupo do dia e, em menor peso, perto do alojamento desse dia.
      return distanceMeters(c, anchor) + (base ? 0.5 * distanceMeters(c, base) : 0);
    };

    // Atribuição gulosa: primeiro os pontos com mais a perder se não ficarem no melhor dia.
    const prefs = free.map((p) => {
      const ranked = dayNumbers.map((d) => ({ d, c: cost(p, d) })).sort((a, b) => a.c - b.c || a.d - b.d);
      const regret = ranked.length > 1 ? ranked[1].c - ranked[0].c : 0;
      return { p, ranked, regret };
    });
    prefs.sort((a, b) => b.regret - a.regret || a.p.id - b.p.id);
    for (const { p, ranked } of prefs) {
      const choice = ranked.find((r) => remaining.get(r.d)! > 0) ?? ranked[0];
      result.get(choice.d)!.push(p);
      remaining.set(choice.d, remaining.get(choice.d)! - 1);
    }

    const signature = dayNumbers.map((d) => result.get(d)!.map((p) => p.id).sort((a, b) => a - b).join(',')).join('|');
    if (signature === previous) break;
    previous = signature;

    for (const d of dayNumbers) {
      const members = [...pinned.get(d)!, ...result.get(d)!].map((p) => p.coordinates!);
      const c = centroid(members);
      if (c) anchors.set(d, c);
    }
  }
  for (const d of dayNumbers) result.get(d)!.sort((a, b) => a.id - b.id);
  return result;
}

/** Dias sem âncora recebem pontos afastados entre si (escolha "mais distante primeiro"). */
function seedMissingAnchors(anchors: Map<number, Coordinates | null>, free: Poi[]) {
  const known = () => [...anchors.values()].filter((a): a is Coordinates => a !== null);
  for (const [d, a] of anchors) {
    if (a) continue;
    const existing = known();
    let best = free[0].coordinates!;
    if (existing.length) {
      let bestDist = -1;
      for (const p of free) {
        const dist = Math.min(...existing.map((e) => distanceMeters(e, p.coordinates!)));
        if (dist > bestDist) {
          bestDist = dist;
          best = p.coordinates!;
        }
      }
    }
    anchors.set(d, best);
  }
}

/* ---------- Ordem das paragens ---------- */

export function orderStops(stops: Poi[], base: Coordinates | null): Poi[] {
  if (stops.length <= 1) return [...stops];
  const pts = stops.map((s) => s.coordinates!);

  if (base) {
    const order = twoOpt(nearestNeighbour(pts, base), pts, base, true);
    return order.map((i) => stops[i]);
  }
  // Sem alojamento: percurso aberto; experimenta cada ponto de partida e fica com o mais curto.
  let bestOrder: number[] = [];
  let bestLen = Infinity;
  for (let start = 0; start < pts.length; start++) {
    const order = twoOpt(nearestNeighbour(pts, pts[start], start), pts, null, false);
    const len = pathLength(order, pts, null, false);
    if (len < bestLen - 1e-6) {
      bestLen = len;
      bestOrder = order;
    }
  }
  return bestOrder.map((i) => stops[i]);
}

function nearestNeighbour(pts: Coordinates[], from: Coordinates, firstIndex?: number): number[] {
  const left = new Set(pts.map((_, i) => i));
  const order: number[] = [];
  let current = from;
  if (firstIndex !== undefined) {
    order.push(firstIndex);
    left.delete(firstIndex);
    current = pts[firstIndex];
  }
  while (left.size) {
    let best = -1;
    let bestDist = Infinity;
    for (const i of left) {
      const d = distanceMeters(current, pts[i]);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    order.push(best);
    left.delete(best);
    current = pts[best];
  }
  return order;
}

function pathLength(order: number[], pts: Coordinates[], base: Coordinates | null, closed: boolean): number {
  const seq = order.map((i) => pts[i]);
  const full = closed && base ? [base, ...seq, base] : seq;
  let total = 0;
  for (let i = 1; i < full.length; i++) total += distanceMeters(full[i - 1], full[i]);
  return total;
}

function twoOpt(order: number[], pts: Coordinates[], base: Coordinates | null, closed: boolean): number[] {
  let best = [...order];
  let bestLen = pathLength(best, pts, base, closed);
  let improved = true;
  while (improved) {
    improved = false;
    for (let i = 0; i < best.length - 1; i++) {
      for (let k = i + 1; k < best.length; k++) {
        const candidate = [...best.slice(0, i), ...best.slice(i, k + 1).reverse(), ...best.slice(k + 1)];
        const len = pathLength(candidate, pts, base, closed);
        if (len < bestLen - 1e-6) {
          best = candidate;
          bestLen = len;
          improved = true;
        }
      }
    }
  }
  return best;
}

/* ---------- Transporte ---------- */

/** Limites usados na sugestão (metros, em linha reta). */
export const WALK_MAX_LEG_M = 2000;
export const CYCLE_MAX_LEG_M = 4000;
export const CYCLE_MAX_DAY_M = 15000;
export const TAXI_MAX_DAY_M = 40000;

export function suggestMode(legsM: number[]): TransportMode {
  if (!legsM.length) return 'walking';
  const maxLeg = Math.max(...legsM);
  const total = legsM.reduce((a, b) => a + b, 0);
  if (maxLeg <= WALK_MAX_LEG_M) return 'walking';
  if (maxLeg <= CYCLE_MAX_LEG_M && total <= CYCLE_MAX_DAY_M) return 'cycling';
  if (total <= TAXI_MAX_DAY_M) return 'taxi';
  return 'car';
}

/** Estimativa quando não há rota real: desvio típico das ruas e velocidades médias em cidade. */
const DETOUR = 1.3;
const SPEED_KMH: Record<TransportMode, number> = { walking: 4.8, cycling: 14, taxi: 22, car: 25 };

export function estimateRoute(straightM: number, mode: TransportMode): { distanceM: number; durationS: number } {
  const distanceM = straightM * DETOUR;
  return { distanceM, durationS: (distanceM / 1000 / SPEED_KMH[mode]) * 3600 };
}
