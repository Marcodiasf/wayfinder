import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Logo } from '@/components/Logo';
import { PressableScale } from '@/components/PressableScale';
import { ProgressRing } from '@/components/ProgressRing';
import { EmptyState, Fab, shadow } from '@/components/ui';
import { loadAllProgress } from '@/db/progress';
import { useRepos } from '@/db/useRepos';
import type { TripProgress } from '@/domain/achievements';
import { endDate, formatDate, todayIso } from '@/domain/dates';
import { planItinerary, type TransportMode } from '@/domain/itinerary';
import { featuredTrip, tripStatus, type TripStatus } from '@/domain/tripStatus';
import type { TripSummary } from '@/domain/types';
import { formatDistance } from '@/domain/units';
import { useDayRoutes } from '@/hooks/useDayRoutes';
import { useFocusData } from '@/hooks/useFocusData';
import { useSettings } from '@/settings/SettingsProvider';
import { useTheme } from '@/theme';
import { haptics } from '@/utils/haptics';

const TILE_COLORS = [
  { bg: '#D7F0F1', fg: '#0E7C86' },
  { bg: '#FEF3C7', fg: '#B45309' },
  { bg: '#EDE9FE', fg: '#6D28D9' },
  { bg: '#FCE7F3', fg: '#BE185D' },
  { bg: '#DCFCE7', fg: '#15803D' },
];

export default function TripsHome() {
  const { t } = useTranslation();
  const { colors, fonts } = useTheme();
  const insets = useSafeAreaInsets();
  const repos = useRepos();
  const { data } = useFocusData(async () => {
    const trips = await repos.trips.list();
    const progress = await loadAllProgress(repos);
    return { trips, progress: new Map(progress.trips.map((p) => [p.tripId, p])) };
  });

  const today = todayIso();
  const featured = data ? featuredTrip(data.trips, today) : null;
  const others = data ? data.trips.filter((tr) => tr.id !== featured?.id) : [];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? t('home.greetingMorning') : hour < 20 ? t('home.greetingAfternoon') : t('home.greetingEvening');
  const openTrip = (id: number) => {
    haptics.light();
    router.push({ pathname: '/trips/[tripId]', params: { tripId: String(id) } });
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: 120 }}>
        <View style={styles.brandRow}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Logo size={34} />
            <Text style={{ fontFamily: fonts.display, fontSize: 20, color: colors.text }}>Wayfinder</Text>
          </View>
        </View>

        <View style={{ paddingHorizontal: 20, marginTop: 18 }}>
          <Text style={{ color: colors.textMuted, fontSize: 14 }}>{greeting}</Text>
          <Text style={{ color: colors.text, fontFamily: fonts.display, fontSize: 30, letterSpacing: -0.6 }}>{t('trips.title')}</Text>
        </View>

        {data && !data.trips.length && <EmptyState icon="airplane" title={t('trips.empty')} hint={t('trips.emptyHint')} />}

        {featured && (
          <Animated.View entering={FadeInDown.springify().damping(18)}>
            <FeaturedCard trip={featured} progress={data?.progress.get(featured.id)} onPress={() => openTrip(featured.id)} />
          </Animated.View>
        )}

        {others.length > 0 && (
          <>
            <Text style={[styles.section, { color: colors.text }]}>{t('home.others')}</Text>
            <View style={{ paddingHorizontal: 20, gap: 10 }}>
              {others.map((trip, i) => (
                <Animated.View key={trip.id} entering={FadeInDown.delay(80 + i * 60).springify().damping(18)}>
                  <TripRow trip={trip} progress={data?.progress.get(trip.id)} status={tripStatus(trip, today)} onPress={() => openTrip(trip.id)} />
                </Animated.View>
              ))}
            </View>
          </>
        )}
      </ScrollView>
      <Fab
        label={t('trips.new')}
        onPress={() => {
          haptics.light();
          router.push('/trips/new');
        }}
      />
    </View>
  );
}

/* ---------- Cartão em destaque ---------- */

function FeaturedCard({ trip, progress, onPress }: { trip: TripSummary; progress?: TripProgress; onPress: () => void }) {
  const { t } = useTranslation();
  const { colors, fonts } = useTheme();
  const { settings, locale } = useSettings();
  const repos = useRepos();
  const status = tripStatus(trip, todayIso());
  const day = status.kind === 'ongoing' ? status.day : 1;

  // Plano do dia (hoje, se a viagem está a decorrer; senão o primeiro dia).
  const [details, setDetails] = useState<{ plan: ReturnType<typeof planItinerary>; modes: Record<number, TransportMode> } | null>(null);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [pois, lodgings, modes] = await Promise.all([
        repos.pois.listByTrip(trip.id),
        repos.lodgings.listByTrip(trip.id),
        repos.itinerary.getModes(trip.id),
      ]);
      if (!cancelled) setDetails({ plan: planItinerary({ days: trip.days, pois, lodgings }), modes });
    })();
    return () => {
      cancelled = true;
    };
  }, [repos, trip.id, trip.days, trip.updatedAt, trip.poiCount, trip.visitedCount]);
  const onlyDay = useMemo(
    () => (details ? { ...details.plan, days: details.plan.days.filter((d) => d.day === day) } : undefined),
    [details, day],
  );
  const routes = useDayRoutes(onlyDay, details?.modes ?? {}, repos.itinerary);
  const planned = details?.plan.days.find((d) => d.day === day);
  const next = planned?.stops.find((s) => !s.visited);
  const route = routes[day];

  const badge = statusLabel(status, trip.days, t);
  const dates = trip.startDate
    ? `${formatDate(trip.startDate, locale)} – ${formatDate(endDate(trip.startDate, trip.days), locale)}`
    : t('common.days', { count: trip.days });
  const percent = progress?.percent ?? null;
  const visitedRatio = trip.poiCount ? trip.visitedCount / trip.poiCount : 0;

  return (
    <PressableScale onPress={onPress} style={[styles.hero, shadow, { backgroundColor: colors.hero }]} accessibilityRole="button">
      <View style={styles.heroTop}>
        <View style={[styles.badge, { backgroundColor: status.kind === 'ongoing' ? colors.explore : colors.heroTrack }]}>
          <Text style={{ color: status.kind === 'ongoing' ? colors.exploreText : colors.heroText, fontSize: 12, fontWeight: '700' }}>{badge}</Text>
        </View>
        <Text style={[styles.heroTitle, { fontFamily: fonts.display, color: colors.heroText }]} numberOfLines={1}>
          {trip.destination}
        </Text>
        <Text style={{ color: colors.heroMuted, fontSize: 13 }} numberOfLines={1}>
          {trip.origin} → {trip.destination} · {dates}
        </Text>
      </View>
      <View style={[styles.heroBottom, { borderTopColor: colors.heroTrack }]}>
        <ProgressRing
          progress={percent !== null ? percent / 100 : visitedRatio}
          color={colors.explore}
          trackColor={colors.heroTrack}
          labelColor={colors.heroText}
          label={percent !== null ? `${Math.round(percent)}%` : `${trip.visitedCount}/${trip.poiCount}`}
          accessibilityLabel={
            percent !== null ? t('home.explored', { percent: Math.round(percent) }) : t('home.visited', { visited: trip.visitedCount, total: trip.poiCount })
          }
        />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: colors.heroText, fontSize: 15, fontWeight: '600' }} numberOfLines={1}>
            {planned && planned.stops.length
              ? t(status.kind === 'ongoing' ? 'home.todayPlan' : 'home.dayPlan', {
                  n: day,
                  count: planned.stops.length,
                  distance: formatDistance(route?.distanceM ?? planned.straightDistanceM, settings.units, locale),
                })
              : t('home.noStops')}
          </Text>
          <Text style={{ color: colors.heroMuted, fontSize: 13 }} numberOfLines={1}>
            {next ? t('home.next', { name: next.name }) : planned?.stops.length ? t('home.dayDone') : t('trips.progress', { visited: trip.visitedCount, total: trip.poiCount })}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={22} color={colors.heroMuted} />
      </View>
    </PressableScale>
  );
}

/* ---------- Outras viagens ---------- */

function TripRow({ trip, progress, status, onPress }: { trip: TripSummary; progress?: TripProgress; status: TripStatus; onPress: () => void }) {
  const { t } = useTranslation();
  const { colors, fonts, dark } = useTheme();
  const { locale } = useSettings();
  const tile = TILE_COLORS[trip.id % TILE_COLORS.length];
  const initials = trip.destination
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const when = trip.startDate ? formatDate(trip.startDate, locale, { month: 'long', year: 'numeric' }) : t('home.noDate');
  const pill =
    progress?.percent != null && progress.percent > 0
      ? t('home.explored', { percent: Math.round(progress.percent) })
      : status.kind === 'upcoming'
        ? t('home.startsIn', { count: status.daysUntil })
        : t('home.visited', { visited: trip.visitedCount, total: trip.poiCount });

  return (
    <PressableScale onPress={onPress} style={[styles.row, { backgroundColor: colors.surface }]} accessibilityRole="button">
      <View style={[styles.tile, { backgroundColor: dark ? tile.fg + '33' : tile.bg }]}>
        <Text style={{ fontFamily: fonts.display, fontSize: 18, color: dark ? '#F1F5F9' : tile.fg }}>{initials}</Text>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600' }} numberOfLines={1}>
          {trip.name}
        </Text>
        <Text style={{ color: colors.textMuted, fontSize: 13 }} numberOfLines={1}>
          {t('common.days', { count: trip.days })} · {when}
        </Text>
      </View>
      <View style={[styles.pill, { backgroundColor: colors.primarySoft }]}>
        <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }} numberOfLines={1}>
          {pill}
        </Text>
      </View>
    </PressableScale>
  );
}

function statusLabel(status: TripStatus, days: number, t: ReturnType<typeof useTranslation>['t']): string {
  switch (status.kind) {
    case 'ongoing':
      return t('home.ongoing', { day: status.day, days });
    case 'upcoming':
      return t('home.startsIn', { count: status.daysUntil });
    case 'finished':
      return t('home.finished');
    default:
      return t('home.noDate');
  }
}

const styles = StyleSheet.create({
  brandRow: { paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  hero: { marginHorizontal: 20, marginTop: 18, borderRadius: 24, overflow: 'hidden' },
  heroTop: { padding: 18, paddingBottom: 16, gap: 6 },
  heroTitle: { fontSize: 32, letterSpacing: -0.6, marginTop: 8 },
  badge: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  heroBottom: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 18, paddingVertical: 14, borderTopWidth: 1 },
  section: { fontSize: 17, fontWeight: '700', paddingHorizontal: 20, marginTop: 24, marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 18 },
  tile: { width: 56, height: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  pill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, maxWidth: 130 },
});
