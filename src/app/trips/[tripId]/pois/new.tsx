import { router, useLocalSearchParams } from 'expo-router';

import { PoiForm } from '@/components/forms/PoiForm';
import { useRepos } from '@/db/useRepos';
import { useFocusData } from '@/hooks/useFocusData';

export default function NewPoiScreen() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  const id = Number(tripId);
  const repos = useRepos();
  const { data: trip } = useFocusData(() => repos.trips.get(id));
  if (!trip) return null;

  return (
    <PoiForm
      trip={trip}
      onSubmit={async (input) => {
        await repos.pois.create(id, input);
        router.back();
      }}
    />
  );
}
