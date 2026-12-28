import { centroid } from '../domain/geo';
import type { Coordinates } from '../domain/types';
import type { LodgingsRepo } from './repositories/lodgings';
import type { PoisRepo } from './repositories/pois';

/** Centro dos pontos e alojamentos já localizados da viagem (orienta a pesquisa de locais). */
export async function loadTripCenter(
  repos: { pois: PoisRepo; lodgings: LodgingsRepo },
  tripId: number,
): Promise<Coordinates | null> {
  const [pois, lodgings] = await Promise.all([repos.pois.listByTrip(tripId), repos.lodgings.listByTrip(tripId)]);
  const located = [...pois, ...lodgings].flatMap((x) => (x.coordinates ? [x.coordinates] : []));
  return centroid(located);
}
