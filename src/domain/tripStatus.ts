import { dateForDay } from './dates';
import type { Trip } from './types';

/** Estado de uma viagem em relação a hoje (datas ISO, sem fuso). */
export type TripStatus =
  | { kind: 'ongoing'; day: number }
  | { kind: 'upcoming'; daysUntil: number }
  | { kind: 'finished' }
  | { kind: 'undated' };

const toUtc = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};

export function tripStatus(trip: Pick<Trip, 'startDate' | 'days'>, todayIso: string): TripStatus {
  if (!trip.startDate) return { kind: 'undated' };
  const today = toUtc(todayIso);
  const start = toUtc(trip.startDate);
  const end = toUtc(dateForDay(trip.startDate, trip.days));
  if (today < start) return { kind: 'upcoming', daysUntil: Math.round((start - today) / 86_400_000) };
  if (today > end) return { kind: 'finished' };
  return { kind: 'ongoing', day: Math.round((today - start) / 86_400_000) + 1 };
}

/**
 * Viagem em destaque no ecrã inicial: a que está a decorrer; senão a próxima;
 * senão a mais recente sem data; senão a última que terminou.
 */
export function featuredTrip<T extends Trip>(trips: T[], todayIso: string): T | null {
  const withStatus = trips.map((t) => ({ t, s: tripStatus(t, todayIso) }));
  const ongoing = withStatus.find((x) => x.s.kind === 'ongoing');
  if (ongoing) return ongoing.t;
  const upcoming = withStatus
    .filter((x) => x.s.kind === 'upcoming')
    .sort((a, b) => (a.s as { daysUntil: number }).daysUntil - (b.s as { daysUntil: number }).daysUntil)[0];
  if (upcoming) return upcoming.t;
  const undated = withStatus.filter((x) => x.s.kind === 'undated').sort((a, b) => b.t.updatedAt.localeCompare(a.t.updatedAt))[0];
  if (undated) return undated.t;
  const finished = withStatus
    .filter((x) => x.s.kind === 'finished')
    .sort((a, b) => (b.t.startDate ?? '').localeCompare(a.t.startDate ?? ''))[0];
  return finished?.t ?? null;
}
