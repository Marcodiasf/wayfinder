import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { CategoryIcon } from '@/components/CategoryIcon';
import { PoiRow } from '@/components/PoiRow';
import { PoiFilterBar } from '@/components/trip/PoiFilterBar';
import { Banner, EmptyState, Fab, IconButton, SegmentedControl, shadow } from '@/components/ui';
import { daysWithoutLodging, lodgingForDay, overlappingDays } from '@/db/repositories/lodgings';
import { useRepos } from '@/db/useRepos';
import { dateForDay, endDate, formatDate } from '@/domain/dates';
import { EMPTY_FILTER, filterPois, sortPois, type PoiFilter } from '@/domain/filters';
import type { Lodging, Poi, Trip } from '@/domain/types';
import { useFocusData } from '@/hooks/useFocusData';
import { useSettings } from '@/settings/SettingsProvider';
import { useTheme } from '@/theme';

/** Separadores do detalhe da viagem. Na Fase 2 entra aqui o separador "Mapa". */
type Tab = 'pois' | 'lodgings' | 'days';

export default function TripDetailScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  const id = Number(tripId);
  const repos = useRepos();
  const [tab, setTab] = useState<Tab>('pois');
  const { data, reload } = useFocusData(async () => ({
    trip: await repos.trips.get(id),
    pois: await repos.pois.listByTrip(id),
    lodgings: await repos.lodgings.listByTrip(id),
  }));

  if (!data) return null;
  const { trip, pois, lodgings } = data;
  if (!trip) return <EmptyState icon="alert-circle-outline" title={t('errors.notFound')} />;

  const params = { tripId: String(id) };
  const fab =
    tab === 'lodgings'
      ? { label: t('lodgings.new'), onPress: () => router.push({ pathname: '/trips/[tripId]/lodgings/new', params }) }
      : { label: t('pois.new'), onPress: () => router.push({ pathname: '/trips/[tripId]/pois/new', params }) };

  const header = (
    <View style={{ gap: 14, marginBottom: 12 }}>
      <TripHero trip={trip} pois={pois} />
      <SegmentedControl<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { value: 'pois', label: t('tripTabs.pois'), icon: 'location' },
          { value: 'lodgings', label: t('tripTabs.lodgings'), icon: 'bed' },
          { value: 'days', label: t('tripTabs.days'), icon: 'calendar' },
        ]}
      />
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen
        options={{
          title: trip.name,
          headerRight: () => (
            <IconButton
              icon="create-outline"
              color={colors.primary}
              label={t('trips.edit')}
              onPress={() => router.push({ pathname: '/trips/[tripId]/edit', params })}
            />
          ),
        }}
      />
      {tab === 'pois' && <PoisTab header={header} trip={trip} pois={pois} reload={reload} />}
      {tab === 'lodgings' && <LodgingsTab header={header} trip={trip} lodgings={lodgings} />}
      {tab === 'days' && <DaysTab header={header} trip={trip} pois={pois} lodgings={lodgings} />}
      {tab !== 'days' && <Fab label={fab.label} onPress={fab.onPress} />}
    </View>
  );
}

/* ---------- Cabeçalho ---------- */

function TripHero({ trip, pois }: { trip: Trip; pois: Poi[] }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { locale } = useSettings();
  const visited = pois.filter((p) => p.visited).length;
  const favorites = pois.filter((p) => p.favorite).length;
  const progress = pois.length ? visited / pois.length : 0;

  return (
    <View style={[styles.hero, { backgroundColor: colors.primary }]}>
      <Text style={styles.heroRoute}>
        {trip.origin} → {trip.destination}
      </Text>
      <Text style={styles.heroMeta}>
        {t('common.days', { count: trip.days })}
        {trip.startDate
          ? ` · ${formatDate(trip.startDate, locale)} – ${formatDate(endDate(trip.startDate, trip.days), locale, { year: 'numeric' })}`
          : ''}
      </Text>
      <View style={styles.heroStats}>
        <Stat icon="location" value={pois.length} />
        <Stat icon="checkmark-circle" value={visited} />
        <Stat icon="star" value={favorites} />
      </View>
      <View style={styles.heroTrack}>
        <View style={[styles.heroFill, { width: `${progress * 100}%` }]} />
      </View>
      <Text style={styles.heroMeta}>
        {pois.length ? t('trips.progress', { visited, total: pois.length }) : t('trips.noPois')}
      </Text>
    </View>
  );
}

function Stat({ icon, value }: { icon: 'location' | 'checkmark-circle' | 'star'; value: number }) {
  return (
    <View style={styles.stat}>
      <Ionicons name={icon} size={16} color="#fff" />
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

/* ---------- Separador: pontos ---------- */

function PoisTab({ header, trip, pois, reload }: { header: React.ReactElement; trip: Trip; pois: Poi[]; reload: () => Promise<void> }) {
  const { t } = useTranslation();
  const { locale } = useSettings();
  const repos = useRepos();
  const [filter, setFilter] = useState<PoiFilter>(EMPTY_FILTER);
  const visible = useMemo(() => sortPois(filterPois(pois, filter), locale), [pois, filter, locale]);

  return (
    <FlatList
      data={visible}
      keyExtractor={(p) => String(p.id)}
      contentContainerStyle={styles.list}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={
        <>
          {header}
          {pois.length > 0 && <PoiFilterBar filter={filter} onChange={setFilter} days={trip.days} />}
        </>
      }
      ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
      renderItem={({ item }) => (
        <PoiRow
          poi={item}
          onPress={() =>
            router.push({ pathname: '/trips/[tripId]/pois/[poiId]', params: { tripId: String(trip.id), poiId: String(item.id) } })
          }
          onToggleFavorite={async () => {
            await repos.pois.setFavorite(item.id, !item.favorite);
            await reload();
          }}
          onToggleVisited={async () => {
            await repos.pois.setVisited(item.id, !item.visited);
            await reload();
          }}
        />
      )}
      ListEmptyComponent={
        pois.length ? (
          <EmptyState icon="funnel-outline" title={t('pois.emptyFiltered')} />
        ) : (
          <EmptyState icon="map-outline" title={t('pois.empty')} hint={t('pois.emptyHint')} />
        )
      }
    />
  );
}

/* ---------- Separador: alojamentos ---------- */

function LodgingsTab({ header, trip, lodgings }: { header: React.ReactElement; trip: Trip; lodgings: Lodging[] }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const missing = daysWithoutLodging(lodgings, trip.days);
  const overlap = overlappingDays(lodgings, trip.days);

  return (
    <FlatList
      data={lodgings}
      keyExtractor={(l) => String(l.id)}
      contentContainerStyle={styles.list}
      ListHeaderComponent={
        <>
          {header}
          {lodgings.length > 0 && missing.length > 0 && (
            <Banner icon="warning-outline" text={t('lodgings.missingDays', { days: missing.join(', ') })} />
          )}
          {overlap.length > 0 && <Banner icon="git-merge-outline" text={t('lodgings.overlapDays', { days: overlap.join(', ') })} />}
        </>
      }
      ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
      renderItem={({ item }) => (
        <Pressable
          onPress={() =>
            router.push({
              pathname: '/trips/[tripId]/lodgings/[lodgingId]',
              params: { tripId: String(trip.id), lodgingId: String(item.id) },
            })
          }
          style={({ pressed }) => [styles.lodging, shadow, { backgroundColor: colors.surface, opacity: pressed ? 0.85 : 1 }]}
        >
          <View style={[styles.lodgingIcon, { backgroundColor: colors.text }]}>
            <Ionicons name="bed" size={20} color={colors.surface} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.lodgingName, { color: colors.text }]}>{item.name}</Text>
            {item.address ? <Text style={{ color: colors.textMuted }}>{item.address}</Text> : null}
          </View>
          <View style={[styles.rangePill, { backgroundColor: colors.primarySoft }]}>
            <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>
              {item.fromDay === item.toDay
                ? t('lodgings.singleDay', { n: item.fromDay })
                : t('lodgings.range', { from: item.fromDay, to: item.toDay })}
            </Text>
          </View>
        </Pressable>
      )}
      ListEmptyComponent={<EmptyState icon="bed-outline" title={t('lodgings.empty')} hint={t('lodgings.emptyHint')} />}
    />
  );
}

/* ---------- Separador: dias (pré-visualização do roteiro) ---------- */

function DaysTab({ header, trip, pois, lodgings }: { header: React.ReactElement; trip: Trip; pois: Poi[]; lodgings: Lodging[] }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { locale } = useSettings();
  const days = Array.from({ length: trip.days }, (_, i) => i + 1);
  const unpinned = pois.filter((p) => p.pinnedDay === null);
  const openPoi = (p: Poi) =>
    router.push({ pathname: '/trips/[tripId]/pois/[poiId]', params: { tripId: String(trip.id), poiId: String(p.id) } });

  return (
    <FlatList
      data={days}
      keyExtractor={String}
      contentContainerStyle={styles.list}
      ListHeaderComponent={header}
      ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
      renderItem={({ item: day }) => {
        const lodging = lodgingForDay(lodgings, day);
        const dayPois = pois.filter((p) => p.pinnedDay === day);
        return (
          <View style={[styles.dayCard, shadow, { backgroundColor: colors.surface }]}>
            <View style={styles.dayHeader}>
              <View style={[styles.dayNumber, { backgroundColor: colors.primary }]}>
                <Text style={{ color: colors.primaryText, fontWeight: '800' }}>{day}</Text>
              </View>
              <Text style={[styles.dayTitle, { color: colors.text }]}>
                {trip.startDate
                  ? t('common.dayWithDate', { n: day, date: formatDate(dateForDay(trip.startDate, day), locale, { weekday: 'long' }) })
                  : t('common.day', { n: day })}
              </Text>
            </View>
            <View style={styles.dayLine}>
              <Ionicons name="bed-outline" size={16} color={lodging ? colors.text : colors.warning} />
              <Text style={{ color: lodging ? colors.text : colors.warning }}>{lodging?.name ?? t('lodgings.none')}</Text>
            </View>
            {dayPois.length ? (
              dayPois.map((p) => (
                <Pressable key={p.id} onPress={() => openPoi(p)} style={styles.dayLine}>
                  <CategoryIcon category={p.category} size={24} visited={p.visited} />
                  <Text style={{ color: p.visited ? colors.textMuted : colors.text, flex: 1 }}>{p.name}</Text>
                </Pressable>
              ))
            ) : (
              <Text style={{ color: colors.textMuted, fontSize: 14 }}>{t('daysView.noPinned')}</Text>
            )}
          </View>
        );
      }}
      ListFooterComponent={
        unpinned.length ? (
          <View style={{ marginTop: 20, gap: 8 }}>
            <Text style={[styles.dayTitle, { color: colors.text }]}>{t('daysView.unpinnedTitle')}</Text>
            <Text style={{ color: colors.textMuted }}>{t('daysView.unpinnedHint')}</Text>
            <View style={styles.unpinnedWrap}>
              {unpinned.map((p) => (
                <Pressable
                  key={p.id}
                  onPress={() => openPoi(p)}
                  style={[styles.unpinnedChip, { backgroundColor: colors.surface, borderColor: colors.border }]}
                >
                  <CategoryIcon category={p.category} size={20} visited={p.visited} />
                  <Text style={{ color: colors.text }}>{p.name}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : undefined
      }
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, paddingBottom: 120 },
  hero: { borderRadius: 18, padding: 18, gap: 6 },
  heroRoute: { color: '#fff', fontSize: 22, fontWeight: '800', letterSpacing: -0.3 },
  heroMeta: { color: 'rgba(255,255,255,0.85)', fontSize: 14 },
  heroStats: { flexDirection: 'row', gap: 16, marginTop: 6 },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  statValue: { color: '#fff', fontWeight: '700', fontSize: 16 },
  heroTrack: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.25)', marginTop: 8, overflow: 'hidden' },
  heroFill: { height: 6, borderRadius: 3, backgroundColor: '#fff' },
  lodging: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14 },
  lodgingIcon: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  lodgingName: { fontSize: 16, fontWeight: '600' },
  rangePill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  dayCard: { borderRadius: 14, padding: 14, gap: 10 },
  dayHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dayNumber: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  dayTitle: { fontSize: 16, fontWeight: '700' },
  dayLine: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  unpinnedWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  unpinnedChip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingVertical: 5, paddingLeft: 5, paddingRight: 12 },
});
