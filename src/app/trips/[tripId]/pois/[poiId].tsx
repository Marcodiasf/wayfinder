import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { PoiForm } from '@/components/forms/PoiForm';
import { EmptyState } from '@/components/ui';
import { loadTripCenter } from '@/db/tripCenter';
import { useRepos } from '@/db/useRepos';
import { useFocusData } from '@/hooks/useFocusData';
import { confirmDestructive } from '@/utils/confirm';

export default function EditPoiScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ tripId: string; poiId: string }>();
  const tripId = Number(params.tripId);
  const poiId = Number(params.poiId);
  const repos = useRepos();
  const { data } = useFocusData(async () => ({
    trip: await repos.trips.get(tripId),
    center: await loadTripCenter(repos, tripId),
    poi: await repos.pois.get(poiId),
  }));

  if (!data) return null;
  const { trip, poi, center } = data;
  if (!trip || !poi) return <EmptyState icon="alert-circle-outline" title={t('errors.notFound')} />;

  return (
    <PoiForm
      trip={trip}
      near={center}
      initial={poi}
      onSubmit={async (input) => {
        await repos.pois.update(poiId, input);
        router.back();
      }}
      onDelete={async () => {
        const ok = await confirmDestructive({
          title: t('pois.deleteTitle'),
          message: t('pois.deleteMessage', { name: poi.name }),
          confirmLabel: t('common.delete'),
          cancelLabel: t('common.cancel'),
        });
        if (!ok) return;
        await repos.pois.remove(poiId);
        router.back();
      }}
    />
  );
}
