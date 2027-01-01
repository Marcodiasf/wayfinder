import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { CategoryIcon } from '@/components/CategoryIcon';
import { PoiRow } from '@/components/PoiRow';
import { PoiFilterBar } from '@/components/trip/PoiFilterBar';
import { Banner, Chip, EmptyState, Fab, IconButton, SegmentedControl, shadow, type IconName } from '@/components/ui';
import { daysWithoutLodging, overlappingDays } from '@/db/repositories/lodgings';
import { useRepos } from '@/db/useRepos';
import { dateForDay, endDate, formatDate } from '@/domain/dates';
import { EMPTY_FILTER, filterPois, sortPois, type PoiFilter } from '@/domain/filters';
import { planItinerary, TRANSPORT_MODES, type PlannedDay, type TransportMode } from '@/domain/itinerary';
import type { Lodging, Poi, Trip } from '@/domain/types';
import { useDayRoutes, type DayRoute } from '@/hooks/useDayRoutes';
import { useExploration } from '@/hooks/useExploration';
import { useFocusData } from '@/hooks/useFocusData';
import { formatDistance, formatDuration } from '@/domain/units';
import { orsApiKey } from '@/services/routing';
import { useSettings } from '@/settings/SettingsProvider';
import { useTheme } from '@/theme';
import { dayColor } from '@/theme/dayColors';

/** Separadores do detalhe da viagem. O mapa abre num ecrã próprio, em ecrã inteiro. */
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

  const areaPoints = useMemo(
    () => (data ? [...data.pois, ...data.lodgings].flatMap((x) => (x.coordinates ? [x.coordinates] : [])) : []),
    [data],
  );
  const exploration = useExploration(id, areaPoints);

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
      <TripHero
        trip={trip}
        pois={pois}
        exploredM={exploration.stats ? exploration.stats.exploredM : exploration.distanceM}
        exploredPercent={exploration.stats?.percent ?? null}
        exploring={exploration.isActiveHere}
      />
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
            <View style={{ flexDirection: 'row', gap: 4 }}>
              <IconButton
                icon="sparkles-outline"
                color={colors.primary}
                label={t('agent.open')}
                onPress={() => router.push({ pathname: '/trips/[tripId]/agent', params })}
              />
              <IconButton
                icon="map-outline"
                color={colors.primary}
                label={t('map.open')}
                onPress={() => router.push({ pathname: '/trips/[tripId]/map', params })}
              />
              <IconButton
                icon="create-outline"
                color={colors.primary}
                label={t('trips.edit')}
                onPress={() => router.push({ pathname: '/trips/[tripId]/edit', params })}
              />
            </View>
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

function TripHero({
  trip,
  pois,
  exploredM,
  exploredPercent,
  exploring,
}: {
  trip: Trip;
  pois: Poi[];
  exploredM: number;
  exploredPercent: number | null;
  exploring: boolean;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { settings, locale } = useSettings();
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
        {(exploredM > 0 || exploring) && (
          <View style={styles.stat}>
            <Ionicons name="footsteps" size={16} color="#fff" />
            <Text style={styles.statValue}>
              {exploredPercent !== null
                ? `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(exploredPercent)}% · `
                : ''}
              {formatDistance(exploredM, settings.units, locale)}
              {exploring ? ` · ${t('explore.trackingBadge')}` : ''}
            </Text>
          </View>
        )}
      </View>
      <View style={styles.heroTrack}>
        <View style={[styles.heroFill, { width: `${progress * 100}%` }]} />
      </View>
      <Text style={styles.heroMeta}>
        {pois.length ? t('trips.progress', { visited, total: pois.length }) : t('trips.noPois')}
      </Text>
      <Pressable
        onPress={() => router.push({ pathname: '/trips/[tripId]/map', params: { tripId: String(trip.id) } })}
        accessibilityRole="button"
        style={({ pressed }) => [styles.mapButton, { opacity: pressed ? 0.85 : 1 }]}
      >
        <Ionicons name="map" size={18} color={colors.primary} />
        <Text style={[styles.mapButtonText, { color: colors.primary }]}>{t('map.open')}</Text>
      </Pressable>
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

/* ---------- Separador: dias (roteiro) ---------- */

const MODE_ICONS: Record<TransportMode, IconName> = {
  walking: 'walk',
  cycling: 'bicycle',
  taxi: 'car-sport',
  car: 'car',
};

function DaysTab({ header, trip, pois, lodgings }: { header: React.ReactElement; trip: Trip; pois: Poi[]; lodgings: Lodging[] }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const repos = useRepos();
  const [modes, setModes] = useState<Record<number, TransportMode>>({});

  useEffect(() => {
    void repos.itinerary.getModes(trip.id).then(setModes);
  }, [repos, trip.id]);

  const plan = useMemo(() => planItinerary({ days: trip.days, pois, lodgings }), [trip.days, pois, lodgings]);
  const routes = useDayRoutes(plan, modes, repos.itinerary);
  const hasKey = orsApiKey() !== null;

  const changeMode = async (day: number, mode: TransportMode | null) => {
    await repos.itinerary.setMode(trip.id, day, mode);
    setModes(await repos.itinerary.getModes(trip.id));
  };

  return (
    <FlatList
      data={plan.days}
      keyExtractor={(d) => String(d.day)}
      contentContainerStyle={styles.list}
      ListHeaderComponent={
        <>
          {header}
          {!hasKey && pois.some((p) => p.coordinates) && <Banner icon="information-circle-outline" text={t('itinerary.noKey')} />}
          {plan.unplaced.length > 0 && (
            <Banner icon="alert-circle-outline" text={t('itinerary.unplaced', { count: plan.unplaced.length })} />
          )}
          <Text style={{ color: colors.textMuted, marginBottom: 12 }}>{t('itinerary.hint')}</Text>
        </>
      }
      ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
      renderItem={({ item }) => (
        <DayCard
          trip={trip}
          planned={item}
          route={routes[item.day]}
          chosenMode={modes[item.day] ?? null}
          onChangeMode={(m) => changeMode(item.day, m)}
        />
      )}
    />
  );
}

function DayCard({
  trip,
  planned,
  route,
  chosenMode,
  onChangeMode,
}: {
  trip: Trip;
  planned: PlannedDay;
  route: DayRoute | undefined;
  chosenMode: TransportMode | null;
  onChangeMode: (m: TransportMode | null) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { settings, locale } = useSettings();
  const [picking, setPicking] = useState(false);
  const color = dayColor(planned.day);
  const mode = chosenMode ?? planned.suggestedMode;
  const hasRoute = planned.waypoints.length >= 2;
  const startsAtLodging = !!planned.lodging?.coordinates && planned.stops.length > 0;
  const openPoi = (p: Poi) =>
    router.push({ pathname: '/trips/[tripId]/pois/[poiId]', params: { tripId: String(trip.id), poiId: String(p.id) } });
  const legLabel = (i: number) => {
    const leg = route?.legs[i];
    if (!leg) return null;
    return `${formatDistance(leg.distanceM, settings.units, locale)} · ${formatDuration(leg.durationS)}`;
  };

  return (
    <View style={[styles.dayCard, shadow, { backgroundColor: colors.surface, borderTopColor: color }]}>
      <View style={styles.dayHeader}>
        <View style={[styles.dayNumber, { backgroundColor: color }]}>
          <Text style={{ color: '#fff', fontWeight: '800' }}>{planned.day}</Text>
        </View>
        <Text style={[styles.dayTitle, { color: colors.text, flex: 1 }]} numberOfLines={1}>
          {trip.startDate
            ? t('common.dayWithDate', {
                n: planned.day,
                date: formatDate(dateForDay(trip.startDate, planned.day), locale, { weekday: 'long' }),
              })
            : t('common.day', { n: planned.day })}
        </Text>
        {hasRoute && (
          <Pressable
            onPress={() => setPicking((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={t('itinerary.chooseMode')}
            style={[styles.modeChip, { backgroundColor: colors.primarySoft }]}
          >
            <Ionicons name={MODE_ICONS[mode]} size={16} color={colors.primary} />
            <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>{t(`itinerary.modes.${mode}`)}</Text>
          </Pressable>
        )}
      </View>

      {picking && (
        <View style={styles.modeRow}>
          <Chip
            label={`${t('itinerary.auto')} (${t(`itinerary.modes.${planned.suggestedMode}`)})`}
            selected={chosenMode === null}
            onPress={() => {
              onChangeMode(null);
              setPicking(false);
            }}
          />
          {TRANSPORT_MODES.map((m) => (
            <Chip
              key={m}
              label={t(`itinerary.modes.${m}`)}
              icon={MODE_ICONS[m]}
              selected={chosenMode === m}
              onPress={() => {
                onChangeMode(m);
                setPicking(false);
              }}
            />
          ))}
        </View>
      )}

      {hasRoute && route && (
        <View style={styles.summary}>
          <Text style={[styles.summaryText, { color: colors.text }]}>
            {formatDistance(route.distanceM, settings.units, locale)} · {formatDuration(route.durationS)}
          </Text>
          {route.status === 'loading' ? (
            <Text style={{ color: colors.textMuted, fontSize: 13 }}>{t('itinerary.calculating')}</Text>
          ) : route.estimated ? (
            <Text style={{ color: colors.textMuted, fontSize: 13 }}>({t('itinerary.estimate')})</Text>
          ) : null}
          {chosenMode === null && <Text style={{ color: colors.textMuted, fontSize: 13 }}>· {t('itinerary.suggested')}</Text>}
        </View>
      )}
      {route?.error && <Text style={{ color: colors.warning, fontSize: 13 }}>{t('itinerary.routeError')}</Text>}

      {planned.stops.length === 0 ? (
        <Text style={{ color: colors.textMuted, fontSize: 14 }}>{t('itinerary.freeDay')}</Text>
      ) : (
        <View style={styles.timeline}>
          {startsAtLodging ? (
            <TimelineRow icon="bed" color={colors.text} label={`${planned.lodging!.name} · ${t('itinerary.start')}`} />
          ) : (
            <Text style={{ color: colors.textMuted, fontSize: 13 }}>{t('itinerary.noLodging')}</Text>
          )}
          {planned.stops.map((p, i) => {
            const legIndex = startsAtLodging ? i : i - 1;
            const leg = legIndex >= 0 ? legLabel(legIndex) : null;
            return (
              <View key={p.id}>
                {leg && <Text style={[styles.leg, { color: colors.textMuted, borderLeftColor: color }]}>{leg}</Text>}
                <Pressable onPress={() => openPoi(p)} style={styles.stopRow}>
                  <View style={[styles.stopNumber, { borderColor: color }]}>
                    <Text style={{ color, fontWeight: '800', fontSize: 12 }}>{i + 1}</Text>
                  </View>
                  <CategoryIcon category={p.category} size={24} visited={p.visited} />
                  <Text style={{ color: p.visited ? colors.textMuted : colors.text, flex: 1 }} numberOfLines={1}>
                    {p.name}
                  </Text>
                  {p.pinnedDay !== null && <Ionicons name="pin" size={14} color={colors.textMuted} />}
                </Pressable>
              </View>
            );
          })}
          {startsAtLodging && (
            <>
              {legLabel(planned.stops.length) && (
                <Text style={[styles.leg, { color: colors.textMuted, borderLeftColor: color }]}>{legLabel(planned.stops.length)}</Text>
              )}
              <TimelineRow icon="bed-outline" color={colors.text} label={t('itinerary.end')} />
            </>
          )}
        </View>
      )}

      {planned.unlocated.length > 0 && (
        <Text style={{ color: colors.warning, fontSize: 13 }}>
          {t('itinerary.unlocated', { names: planned.unlocated.map((p) => p.name).join(', ') })}
        </Text>
      )}

      {hasRoute && (
        <Pressable
          onPress={() =>
            router.push({ pathname: '/trips/[tripId]/map', params: { tripId: String(trip.id), day: String(planned.day) } })
          }
          style={styles.dayMapLink}
        >
          <Ionicons name="map-outline" size={16} color={colors.primary} />
          <Text style={{ color: colors.primary, fontWeight: '700' }}>{t('itinerary.viewDay')}</Text>
        </Pressable>
      )}
    </View>
  );
}

function TimelineRow({ icon, color, label }: { icon: IconName; color: string; label: string }) {
  return (
    <View style={styles.stopRow}>
      <Ionicons name={icon} size={18} color={color} style={{ width: 24, textAlign: 'center' }} />
      <Text style={{ color, flex: 1 }} numberOfLines={1}>
        {label}
      </Text>
    </View>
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
  mapButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingVertical: 11,
    marginTop: 10,
  },
  mapButtonText: { fontSize: 15, fontWeight: '700' },
  lodging: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14 },
  lodgingIcon: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  lodgingName: { fontSize: 16, fontWeight: '600' },
  rangePill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  dayCard: { borderRadius: 14, padding: 14, gap: 10, borderTopWidth: 4 },
  modeChip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  modeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  summary: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  summaryText: { fontSize: 16, fontWeight: '700' },
  timeline: { gap: 2 },
  stopRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 5 },
  stopNumber: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  leg: { fontSize: 12, marginLeft: 10, paddingLeft: 20, borderLeftWidth: 2, paddingVertical: 2 },
  dayMapLink: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 4 },
  dayHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dayNumber: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  dayTitle: { fontSize: 16, fontWeight: '700' },
});
