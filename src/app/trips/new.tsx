import { router } from 'expo-router';

import { TripForm } from '@/components/forms/TripForm';
import { useRepos } from '@/db/useRepos';

export default function NewTripScreen() {
  const repos = useRepos();
  return (
    <TripForm
      onSubmit={async (input) => {
        const id = await repos.trips.create(input);
        router.replace({ pathname: '/trips/[tripId]', params: { tripId: String(id) } });
      }}
    />
  );
}
