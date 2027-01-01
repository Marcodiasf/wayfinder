import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';

import { PoiFilterBar } from '@/components/trip/PoiFilterBar';
import { SwipePoiRow } from '@/components/trip/SwipePoiRow';
import { Banner, EmptyState } from '@/components/ui';
import { daysWithoutLodging, overlappingDays } from '@/db/repositories/lodgings';
import { dateForDay, formatDate } from '@/domain/dates';
import { EMPTY_FILTER, filterPois, sortPois, type PoiFilter } from '@/domain/filters';
import type { Itinerary } from '@/domain/itinerary';
import type { Lodging, Poi, Trip } from '@/domain/types';
import { useSettings } from '@/settings/SettingsProvider';
import { useTheme } from '@/theme';
import { dayColor } from '@/theme/dayColors';

export interface PoiActions {
  onToggleVisited: (poi: Poi) => void;
  onToggleFavorite: (poi: Poi) => void;
  onPinDay: (poi: Poi) => void;
}

/**
 * Pontos da viagem. Com um dia escolhido, mostra as paragens desse dia pela ordem
 * a visitar; em «Todos», agrupa-os pelos dias do roteiro.
 */
export function PoisSection({
  trip,
  pois,
  plan,
  selectedDay,
  actions,
}: {
  trip: Trip;
  pois: Poi[];
  plan: Itinerary;
  selectedDay: number | null;
  actions: PoiActions;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { locale } = useSettings();
  const [filter, setFilter] = useState<PoiFilter>(EMPTY_FILTER);

  const groups = useMemo(() => {
    const allowed = new Set(filterPois(pois, { ...filter, day: 'all' }).map((p) => p.id));
    const byId = new Map(pois.map((p) => [p.id, p]));
    const placed = new Set<number>();
    const days = plan.days
      .filter((d) => selectedDay === null || d.day === selectedDay)
      .map((d) => {
        const ordered = [...d.stops, ...d.unlocated];
        ordered.forEach((p) => placed.add(p.id));
        return {
          day: d.day as number | null,
          // As paragens guardam a ordem da rota; os dados frescos vêm de `byId`.
          items: ordered
            .map((p, i) => ({ poi: byId.get(p.id) ?? p, order: i < d.stops.length ? i + 1 : undefined }))
            .filter((x) => allowed.has(x.poi.id)),
        };
      });
    if (selectedDay === null) {
      plan.days.forEach((d) => [...d.stops, ...d.unlocated].forEach((p) => placed.add(p.id)));
      const rest = sortPois(
        pois.filter((p) => !placed.has(p.id) && allowed.has(p.id)),
        locale,
      ).map((poi) => ({ poi, order: undefined }));
      if (rest.length) days.push({ day: null, items: rest });
    }
    return days.filter((g) => g.items.length > 0);
  }, [pois, plan, selectedDay, filter, locale]);

  if (!pois.length) return <EmptyState icon="map-outline" title={t('pois.empty')} hint={t('pois.emptyHint')} />;

  const open = (p: Poi) =>
    router.push({ pathname: '/trips/[tripId]/pois/[poiId]', params: { tripId: String(trip.id), poiId: String(p.id) } });

  return (
    <View style={{ gap: 10 }}>
      <PoiFilterBar filter={filter} onChange={setFilter} days={trip.days} hideDays />
      <View style={styles.hint}>
        <Ionicons name="swap-horizontal" size={14} color={colors.textMuted} />
        <Text style={{ color: colors.textMuted, fontSize: 12, flex: 1 }}>{t('trip.swipeHint')}</Text>
      </View>
      {groups.length === 0 && <EmptyState icon="funnel-outline" title={t('pois.emptyFiltered')} />}
      {groups.map((g) => (
        <Animated.View key={g.day ?? 'rest'} entering={FadeIn} layout={LinearTransition} style={{ gap: 8 }}>
          <View style={styles.groupHeader}>
            {g.day !== null && <View style={[styles.dot, { backgroundColor: dayColor(g.day) }]} />}
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15, flex: 1 }}>
              {g.day === null
                ? t('itinerary.auto')
                : trip.startDate
                  ? t('common.dayWithDate', { n: g.day, date: formatDate(dateForDay(trip.startDate, g.day), locale, { weekday: 'long' }) })
                  : t('common.day', { n: g.day })}
            </Text>
            <Text style={{ color: colors.textMuted, fontSize: 13 }}>
              {g.items.filter((x) => x.poi.visited).length}/{g.items.length}
            </Text>
          </View>
          {g.items.map(({ poi, order }) => (
            <Animated.View key={poi.id} layout={LinearTransition}>
              <SwipePoiRow
                poi={poi}
                order={order}
                orderColor={g.day !== null ? dayColor(g.day) : undefined}
                onPress={() => open(poi)}
                onToggleFavorite={() => actions.onToggleFavorite(poi)}
                onToggleVisited={() => actions.onToggleVisited(poi)}
                onPinDay={() => actions.onPinDay(poi)}
              />
            </Animated.View>
          ))}
        </Animated.View>
      ))}
    </View>
  );
}

/** Alojamentos da viagem. */
export function LodgingsSection({ trip, lodgings }: { trip: Trip; lodgings: Lodging[] }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const missing = daysWithoutLodging(lodgings, trip.days);
  const overlap = overlappingDays(lodgings, trip.days);
  if (!lodgings.length) return <EmptyState icon="bed-outline" title={t('lodgings.empty')} hint={t('lodgings.emptyHint')} />;
  return (
    <View style={{ gap: 10 }}>
      {missing.length > 0 && <Banner icon="warning-outline" text={t('lodgings.missingDays', { days: missing.join(', ') })} />}
      {overlap.length > 0 && <Banner icon="git-merge-outline" text={t('lodgings.overlapDays', { days: overlap.join(', ') })} />}
      {lodgings.map((item) => (
        <Pressable
          key={item.id}
          onPress={() =>
            router.push({
              pathname: '/trips/[tripId]/lodgings/[lodgingId]',
              params: { tripId: String(trip.id), lodgingId: String(item.id) },
            })
          }
          style={({ pressed }) => [styles.lodging, { backgroundColor: colors.surfaceAlt, opacity: pressed ? 0.85 : 1 }]}
        >
          <View style={[styles.lodgingIcon, { backgroundColor: colors.text }]}>
            <Ionicons name="bed" size={20} color={colors.surface} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: colors.text, fontSize: 16, fontWeight: '600' }}>{item.name}</Text>
            {item.address ? (
              <Text style={{ color: colors.textMuted }} numberOfLines={1}>
                {item.address}
              </Text>
            ) : null}
          </View>
          <View style={[styles.rangePill, { backgroundColor: colors.primarySoft }]}>
            <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>
              {item.fromDay === item.toDay
                ? t('lodgings.singleDay', { n: item.fromDay })
                : t('lodgings.range', { from: item.fromDay, to: item.toDay })}
            </Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  hint: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  groupHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  lodging: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14 },
  lodgingIcon: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  rangePill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
});
