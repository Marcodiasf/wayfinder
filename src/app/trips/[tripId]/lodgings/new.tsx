import { router, useLocalSearchParams } from 'expo-router';

import { LodgingForm } from '@/components/forms/LodgingForm';
import { daysWithoutLodging } from '@/db/repositories/lodgings';
import { useRepos } from '@/db/useRepos';
import { useFocusData } from '@/hooks/useFocusData';

export default function NewLodgingScreen() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  const id = Number(tripId);
  const repos = useRepos();
  const { data } = useFocusData(async () => ({
    trip: await repos.trips.get(id),
    lodgings: await repos.lodgings.listByTrip(id),
  }));
  if (!data?.trip) return null;
  const { trip, lodgings } = data;

  return (
    <LodgingForm
      trip={trip}
      suggestedFromDay={daysWithoutLodging(lodgings, trip.days)[0] ?? 1}
      onSubmit={async (input) => {
        await repos.lodgings.create(id, input);
        router.back();
      }}
    />
  );
}
