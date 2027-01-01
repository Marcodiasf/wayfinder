import type { TripProgress } from '../domain/achievements';
import { explorationStats, matchExplored, splitIntoPieces } from '../domain/streets';
import { buildSegments, exploredDistanceMeters } from '../domain/tracking';
import type { PoisRepo } from './repositories/pois';
import type { StreetsRepo } from './repositories/streets';
import type { TracksRepo } from './repositories/tracks';
import type { TripsRepo } from './repositories/trips';

type Repos = { trips: TripsRepo; pois: PoisRepo; tracks: TracksRepo; streets: StreetsRepo };

/**
 * Progresso de exploração de cada viagem (distância, % da zona, ruas, pontos visitados)
 * e os instantes de todos os pontos GPS (para sequências e medalhas por hora).
 * Usa as ruas da zona já guardadas; não faz pedidos à internet.
 */
export async function loadAllProgress(repos: Repos): Promise<{ trips: TripProgress[]; trackTimestamps: number[] }> {
  const trips = await repos.trips.list();
  const result: TripProgress[] = [];
  const trackTimestamps: number[] = [];
  for (const trip of trips) {
    const sessions = await repos.tracks.pointsBySession(trip.id);
    const points = sessions.flat();
    for (const p of points) trackTimestamps.push(p.timestamp);
    const rawM = exploredDistanceMeters(sessions.flatMap(buildSegments));
    const area = points.length ? await repos.streets.getArea(trip.id) : null;
    let exploredM = rawM;
    let percent: number | null = null;
    if (area && area.streets.length) {
      const pieces = splitIntoPieces(area.streets);
      const stats = explorationStats(pieces, matchExplored(pieces, points));
      exploredM = stats.exploredM;
      percent = stats.percent;
    }
    result.push({
      tripId: trip.id,
      name: trip.name,
      exploredM,
      percent,
      streetsExplored: (await repos.streets.exploredWayIds(trip.id)).size,
      poisVisited: trip.visitedCount,
      poisTotal: trip.poiCount,
    });
  }
  return { trips: result, trackTimestamps };
}
