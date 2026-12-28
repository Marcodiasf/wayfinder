import { useSQLiteContext } from 'expo-sqlite';
import { useMemo } from 'react';

import { createLodgingsRepo } from './repositories/lodgings';
import { createPoisRepo } from './repositories/pois';
import { createTripsRepo } from './repositories/trips';

/** Acesso aos repositórios a partir dos ecrãs. */
export function useRepos() {
  const db = useSQLiteContext();
  return useMemo(
    () => ({
      trips: createTripsRepo(db),
      pois: createPoisRepo(db),
      lodgings: createLodgingsRepo(db),
    }),
    [db],
  );
}
