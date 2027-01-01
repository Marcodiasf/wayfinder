import { useSQLiteContext } from 'expo-sqlite';
import { useMemo } from 'react';

import { createItineraryRepo } from './repositories/itinerary';
import { createLodgingsRepo } from './repositories/lodgings';
import { createPoisRepo } from './repositories/pois';
import { createStreetsRepo } from './repositories/streets';
import { createTracksRepo } from './repositories/tracks';
import { createTripsRepo } from './repositories/trips';

/** Acesso aos repositórios a partir dos ecrãs. */
export function useRepos() {
  const db = useSQLiteContext();
  return useMemo(
    () => ({
      trips: createTripsRepo(db),
      pois: createPoisRepo(db),
      lodgings: createLodgingsRepo(db),
      itinerary: createItineraryRepo(db),
      tracks: createTracksRepo(db),
      streets: createStreetsRepo(db),
    }),
    [db],
  );
}
