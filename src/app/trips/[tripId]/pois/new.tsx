import { router, useLocalSearchParams } from 'expo-router';

import { PoiForm } from '@/components/forms/PoiForm';
import { loadTripCenter } from '@/db/tripCenter';
import { useRepos } from '@/db/useRepos';
import { useFocusData } from '@/hooks/useFocusData';

export default function NewPoiScreen() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  const id = Number(tripId);
  const repos = useRepos();
  const { data } = useFocusData(async () => ({ trip: await repos.trips.get(id), center: await loadTripCenter(repos, id) }));
  if (!data?.trip) return null;
  const { trip, center } = data;

  return (
    <PoiForm
      trip={trip}
      near={center}
      onSubmit={async (input) => {
        await repos.pois.create(id, input);
        router.back();
      }}
    />
  );
}
