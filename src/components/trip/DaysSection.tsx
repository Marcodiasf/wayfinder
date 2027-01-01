import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CategoryIcon } from '@/components/CategoryIcon';
import { Banner, Chip, type IconName } from '@/components/ui';
import { dateForDay, formatDate } from '@/domain/dates';
import { TRANSPORT_MODES, type Itinerary, type PlannedDay, type TransportMode } from '@/domain/itinerary';
import type { Poi, Trip } from '@/domain/types';
import { formatDistance, formatDuration } from '@/domain/units';
import type { DayRoute } from '@/hooks/useDayRoutes';
import { orsApiKey } from '@/services/routing';
import { useSettings } from '@/settings/SettingsProvider';
import { useTheme } from '@/theme';
import { dayColor } from '@/theme/dayColors';

export const MODE_ICONS: Record<TransportMode, IconName> = {
  walking: 'walk',
  cycling: 'bicycle',
  taxi: 'car-sport',
  car: 'car',
};

/** Roteiro dia a dia (dentro do painel da viagem). */
export function DaysSection({
  trip,
  plan,
  routes,
  modes,
  hasLocatedPois,
  onChangeMode,
  onShowDay,
}: {
  trip: Trip;
  plan: Itinerary;
  routes: Record<number, DayRoute>;
  modes: Record<number, TransportMode>;
  hasLocatedPois: boolean;
  onChangeMode: (day: number, mode: TransportMode | null) => void;
  onShowDay: (day: number) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={{ gap: 12 }}>
      {orsApiKey() === null && hasLocatedPois && <Banner icon="information-circle-outline" text={t('itinerary.noKey')} />}
      {plan.unplaced.length > 0 && <Banner icon="alert-circle-outline" text={t('itinerary.unplaced', { count: plan.unplaced.length })} />}
      <Text style={{ color: colors.textMuted }}>{t('itinerary.hint')}</Text>
      {plan.days.map((d) => (
        <DayCard
          key={d.day}
          trip={trip}
          planned={d}
          route={routes[d.day]}
          chosenMode={modes[d.day] ?? null}
          onChangeMode={(m) => onChangeMode(d.day, m)}
          onShowDay={() => onShowDay(d.day)}
        />
      ))}
    </View>
  );
}

function DayCard({
  trip,
  planned,
  route,
  chosenMode,
  onChangeMode,
  onShowDay,
}: {
  trip: Trip;
  planned: PlannedDay;
  route: DayRoute | undefined;
  chosenMode: TransportMode | null;
  onChangeMode: (m: TransportMode | null) => void;
  onShowDay: () => void;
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
    <View style={[styles.dayCard, { backgroundColor: colors.surfaceAlt, borderLeftColor: color }]}>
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
        <Pressable onPress={onShowDay} style={styles.dayMapLink} accessibilityRole="button">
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
  dayCard: { borderRadius: 16, padding: 14, gap: 10, borderLeftWidth: 4 },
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
