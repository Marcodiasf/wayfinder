/**
 * Conquistas (lógica pura): níveis de explorador pelos quilómetros explorados
 * e medalhas com progresso. Os textos estão nas traduções (`achievements.*`).
 */

export interface TripProgress {
  tripId: number;
  name: string;
  exploredM: number;
  /** Percentagem das ruas da zona (null se as ruas da zona ainda não foram carregadas). */
  percent: number | null;
  streetsExplored: number;
  poisVisited: number;
  poisTotal: number;
}

export interface AchievementInput {
  trips: TripProgress[];
  /** Instantes (ms) dos pontos GPS registados, de todas as viagens. */
  trackTimestamps: number[];
  /** Hoje, para calcular a sequência de dias. */
  now: Date;
}

/** Pontos visitados para a medalha «Colecionador». */
export const COLLECTOR_TARGET = 25;

export const LEVEL_THRESHOLDS_KM = [0, 1, 5, 15, 30, 60, 100, 200];
export const LEVEL_IDS = ['tourist', 'stroller', 'walker', 'urban', 'scout', 'cartographer', 'adventurer', 'legend'] as const;
export type LevelId = (typeof LEVEL_IDS)[number];

export interface Level {
  level: number; // 1..8
  id: LevelId;
  /** 0..1 até ao próximo nível (1 no último). */
  progress: number;
  /** Metros que faltam para o próximo nível (0 no último). */
  remainingM: number;
  nextLevel: number | null;
}

export function levelFor(totalM: number): Level {
  const km = totalM / 1000;
  let i = 0;
  while (i + 1 < LEVEL_THRESHOLDS_KM.length && km >= LEVEL_THRESHOLDS_KM[i + 1]) i++;
  const isLast = i === LEVEL_THRESHOLDS_KM.length - 1;
  const from = LEVEL_THRESHOLDS_KM[i];
  const to = isLast ? from : LEVEL_THRESHOLDS_KM[i + 1];
  return {
    level: i + 1,
    id: LEVEL_IDS[i],
    progress: isLast ? 1 : (km - from) / (to - from),
    remainingM: isLast ? 0 : Math.max(0, (to - km) * 1000),
    nextLevel: isLast ? null : i + 2,
  };
}

export type MedalId =
  | 'firstSteps'
  | 'tenKm'
  | 'marathon'
  | 'neighborhood'
  | 'halfCity'
  | 'collector'
  | 'streak3'
  | 'earlyBird'
  | 'nightOwl';

export interface Medal {
  id: MedalId;
  icon: string;
  color: string;
  earned: boolean;
  /** 0..1 */
  progress: number;
  /** Valor atual e alvo (para "9 de 25"); null nas medalhas sim/não. */
  value: number | null;
  target: number | null;
}

export interface Achievements {
  totalM: number;
  streets: number;
  poisVisited: number;
  streakDays: number;
  level: Level;
  medals: Medal[];
}

export function computeAchievements({ trips, trackTimestamps, now }: AchievementInput): Achievements {
  const totalM = trips.reduce((s, t) => s + t.exploredM, 0);
  const maxTripM = Math.max(0, ...trips.map((t) => t.exploredM));
  const maxPercent = Math.max(0, ...trips.map((t) => t.percent ?? 0));
  const poisVisited = trips.reduce((s, t) => s + t.poisVisited, 0);
  const streets = trips.reduce((s, t) => s + t.streetsExplored, 0);
  const streakDays = currentStreak(trackTimestamps, now);
  const hours = trackTimestamps.map((ts) => new Date(ts).getHours());

  const numeric = (id: MedalId, icon: string, color: string, value: number, target: number): Medal => ({
    id,
    icon,
    color,
    earned: value >= target,
    progress: Math.min(1, value / target),
    value: Math.floor(value * 10) / 10,
    target,
  });
  const flag = (id: MedalId, icon: string, color: string, earned: boolean): Medal => ({
    id,
    icon,
    color,
    earned,
    progress: earned ? 1 : 0,
    value: null,
    target: null,
  });

  const medals: Medal[] = [
    numeric('firstSteps', 'footsteps', '#16A34A', totalM / 1000, 1),
    numeric('tenKm', 'walk', '#0E7C86', totalM / 1000, 10),
    numeric('marathon', 'trophy', '#B45309', maxTripM / 1000, 42),
    numeric('neighborhood', 'compass', '#0891B2', maxPercent, 25),
    numeric('halfCity', 'map', '#7C3AED', maxPercent, 50),
    numeric('collector', 'flag', '#DB2777', poisVisited, COLLECTOR_TARGET),
    numeric('streak3', 'flame', '#EA580C', streakDays, 3),
    flag('earlyBird', 'sunny', '#F59E0B', hours.some((h) => h < 8)),
    flag('nightOwl', 'moon', '#4F46E5', hours.some((h) => h >= 22)),
  ];

  return { totalM, streets, poisVisited, streakDays, level: levelFor(totalM), medals };
}

/** Dias seguidos com exploração, terminando hoje ou ontem (dias locais). */
export function currentStreak(timestamps: number[], now: Date): number {
  const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const days = new Set(timestamps.map((ts) => dayKey(new Date(ts))));
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (days.has(dayKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/** A medalha por ganhar mais perto de ser conseguida (para os avisos "faltam X"). */
export function nextMedal(medals: Medal[]): Medal | null {
  return (
    medals
      .filter((m) => !m.earned && m.target !== null && m.progress > 0)
      .sort((a, b) => b.progress - a.progress)[0] ?? null
  );
}
