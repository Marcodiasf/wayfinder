import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { TripForm } from '@/components/forms/TripForm';
import { EmptyState } from '@/components/ui';
import { useRepos } from '@/db/useRepos';
import { useFocusData } from '@/hooks/useFocusData';
import { confirmDestructive } from '@/utils/confirm';

export default function EditTripScreen() {
  const { t } = useTranslation();
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  const id = Number(tripId);
  const repos = useRepos();
  const { data: trip } = useFocusData(() => repos.trips.get(id));

  if (trip === undefined) return null;
  if (trip === null) return <EmptyState icon="alert-circle-outline" title={t('errors.notFound')} />;

  return (
    <TripForm
      initial={trip}
      onSubmit={async (input) => {
        await repos.trips.update(id, input);
        router.back();
      }}
      onDelete={async () => {
        const ok = await confirmDestructive({
          title: t('trips.deleteTitle'),
          message: t('trips.deleteMessage', { name: trip.name }),
          confirmLabel: t('common.delete'),
          cancelLabel: t('common.cancel'),
        });
        if (!ok) return;
        await repos.trips.remove(id);
        router.dismissTo('/');
      }}
    />
  );
}
