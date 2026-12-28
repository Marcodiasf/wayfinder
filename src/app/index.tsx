import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { EmptyState, Fab, IconButton, shadow } from '@/components/ui';
import { useRepos } from '@/db/useRepos';
import { endDate, formatDate } from '@/domain/dates';
import type { TripSummary } from '@/domain/types';
import { useFocusData } from '@/hooks/useFocusData';
import { useSettings } from '@/settings/SettingsProvider';
import { useTheme } from '@/theme';

export default function TripsScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const repos = useRepos();
  const { data: trips } = useFocusData(() => repos.trips.list());

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <IconButton icon="settings-outline" color={colors.primary} label={t('settings.title')} onPress={() => router.push('/settings')} />
          ),
        }}
      />
      <FlatList
        data={trips ?? []}
        keyExtractor={(trip) => String(trip.id)}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.list}
        renderItem={({ item }) => <TripCard trip={item} />}
        ListEmptyComponent={trips ? <EmptyState icon="airplane" title={t('trips.empty')} hint={t('trips.emptyHint')} /> : undefined}
      />
      <Fab label={t('trips.new')} onPress={() => router.push('/trips/new')} />
    </View>
  );
}

function TripCard({ trip }: { trip: TripSummary }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { locale } = useSettings();
  const progress = trip.poiCount ? trip.visitedCount / trip.poiCount : 0;
  const dates = trip.startDate
    ? `${formatDate(trip.startDate, locale)} – ${formatDate(endDate(trip.startDate, trip.days), locale, { year: 'numeric' })}`
    : null;

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/trips/[tripId]', params: { tripId: String(trip.id) } })}
      style={({ pressed }) => [styles.card, shadow, { backgroundColor: colors.surface, opacity: pressed ? 0.9 : 1 }]}
    >
      <View style={[styles.cardBand, { backgroundColor: colors.primary }]}>
        <Text style={styles.destination} numberOfLines={1}>
          {trip.destination}
        </Text>
        <View style={styles.daysPill}>
          <Text style={styles.daysPillText}>{t('common.days', { count: trip.days })}</Text>
        </View>
      </View>
      <View style={styles.cardBody}>
        <Text style={[styles.tripName, { color: colors.text }]} numberOfLines={1}>
          {trip.name}
        </Text>
        <View style={styles.metaRow}>
          <Ionicons name="navigate-outline" size={14} color={colors.textMuted} />
          <Text style={[styles.meta, { color: colors.textMuted }]} numberOfLines={1}>
            {trip.origin} → {trip.destination}
          </Text>
        </View>
        {dates && (
          <View style={styles.metaRow}>
            <Ionicons name="calendar-outline" size={14} color={colors.textMuted} />
            <Text style={[styles.meta, { color: colors.textMuted }]}>{dates}</Text>
          </View>
        )}
        <View style={[styles.progressTrack, { backgroundColor: colors.surfaceAlt }]}>
          <View style={[styles.progressFill, { width: `${progress * 100}%`, backgroundColor: colors.success }]} />
        </View>
        <View style={styles.footerRow}>
          <Text style={[styles.meta, { color: colors.textMuted }]}>
            {trip.poiCount ? t('trips.progress', { visited: trip.visitedCount, total: trip.poiCount }) : t('trips.noPois')}
          </Text>
          {trip.lodgingCount > 0 && (
            <View style={styles.metaRow}>
              <Ionicons name="bed-outline" size={14} color={colors.textMuted} />
              <Text style={[styles.meta, { color: colors.textMuted }]}>{t('trips.lodgings', { count: trip.lodgingCount })}</Text>
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, paddingBottom: 120, gap: 16 },
  card: { borderRadius: 18, overflow: 'hidden' },
  cardBand: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14 },
  destination: { flex: 1, color: '#fff', fontSize: 22, fontWeight: '800', letterSpacing: -0.3 },
  daysPill: { backgroundColor: 'rgba(255,255,255,0.22)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  daysPillText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  cardBody: { padding: 16, gap: 6 },
  tripName: { fontSize: 17, fontWeight: '700' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  meta: { fontSize: 14 },
  progressTrack: { height: 6, borderRadius: 3, marginTop: 8, overflow: 'hidden' },
  progressFill: { height: 6, borderRadius: 3 },
  footerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 },
});
