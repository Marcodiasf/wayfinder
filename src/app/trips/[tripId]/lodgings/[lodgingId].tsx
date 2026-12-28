import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { LodgingForm } from '@/components/forms/LodgingForm';
import { EmptyState } from '@/components/ui';
import { loadTripCenter } from '@/db/tripCenter';
import { useRepos } from '@/db/useRepos';
import { useFocusData } from '@/hooks/useFocusData';
import { confirmDestructive } from '@/utils/confirm';

export default function EditLodgingScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ tripId: string; lodgingId: string }>();
  const tripId = Number(params.tripId);
  const lodgingId = Number(params.lodgingId);
  const repos = useRepos();
  const { data } = useFocusData(async () => ({
    trip: await repos.trips.get(tripId),
    center: await loadTripCenter(repos, tripId),
    lodging: await repos.lodgings.get(lodgingId),
  }));

  if (!data) return null;
  const { trip, lodging, center } = data;
  if (!trip || !lodging) return <EmptyState icon="alert-circle-outline" title={t('errors.notFound')} />;

  return (
    <LodgingForm
      trip={trip}
      near={center}
      initial={lodging}
      onSubmit={async (input) => {
        await repos.lodgings.update(lodgingId, input);
        router.back();
      }}
      onDelete={async () => {
        const ok = await confirmDestructive({
          title: t('lodgings.deleteTitle'),
          message: t('lodgings.deleteMessage', { name: lodging.name }),
          confirmLabel: t('common.delete'),
          cancelLabel: t('common.cancel'),
        });
        if (!ok) return;
        await repos.lodgings.remove(lodgingId);
        router.back();
      }}
    />
  );
}
