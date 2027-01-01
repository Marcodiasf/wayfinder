import Ionicons from '@expo/vector-icons/Ionicons';
import {
  Camera,
  GeoJSONSource,
  Layer,
  Map,
  Marker,
  UserLocation,
  type CameraRef,
  type InitialViewState,
} from '@maplibre/maplibre-react-native';
import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PressableScale } from '@/components/PressableScale';
import { ProgressRing } from '@/components/ProgressRing';
import { Toast, useToast } from '@/components/Toast';
import { LodgingMarkerView, PoiMarkerView } from '@/components/map/Markers';
import { BottomSheet, type BottomSheetHandle } from '@/components/trip/BottomSheet';
import { DaysSection, MODE_ICONS } from '@/components/trip/DaysSection';
import { LodgingsSection, PoisSection, type PoiActions } from '@/components/trip/ListSections';
import { LodgingCard, PoiCard } from '@/components/trip/MapCards';
import { EmptyState, IconButton, SegmentedControl, shadow, type IconName } from '@/components/ui';
import { useRepos } from '@/db/useRepos';
import { COLLECTOR_TARGET } from '@/domain/achievements';
import { dateForDay, endDate, formatDate, todayIso } from '@/domain/dates';
import { boundsOf } from '@/domain/geo';
import { planItinerary, type TransportMode } from '@/domain/itinerary';
import { tripStatus } from '@/domain/tripStatus';
import type { Coordinates, Poi } from '@/domain/types';
import { formatDistance, formatDuration } from '@/domain/units';
import { useDayRoutes } from '@/hooks/useDayRoutes';
import { useExploration } from '@/hooks/useExploration';
import { useFocusData } from '@/hooks/useFocusData';
import { mapStyleFor } from '@/services/mapStyle';
import { useSettings } from '@/settings/SettingsProvider';
import { useTheme } from '@/theme';
import { dayColor } from '@/theme/dayColors';
import { haptics } from '@/utils/haptics';

type Selection = { kind: 'poi'; id: number } | { kind: 'lodging'; id: number } | null;
type Tab = 'pois' | 'days' | 'lodgings';

/** Contorno da zona da viagem (onde se calcula a percentagem explorada). */
function areaOutline([w, s, e, n]: [number, number, number, number]) {
  return {
    type: 'Feature' as const,
    properties: {},
    geometry: { type: 'LineString' as const, coordinates: [[w, s], [e, s], [e, n], [w, n], [w, s]] },
  };
}

const lngLat = (c: Coordinates): [number, number] => [c.longitude, c.latitude];
/** Espaço a deixar livre no mapa: barra de topo e painel recolhido. */
const MAP_PADDING = { top: 150, right: 50, bottom: 300, left: 50 };

/**
 * Ecrã da viagem: o mapa ocupa o ecrã inteiro e tudo o resto vive num painel
 * que desliza de baixo (dias, resumo, explorar, pontos, roteiro e estadias).
 */
export default function TripScreen() {
  const { t } = useTranslation();
  const { colors, dark, fonts } = useTheme();
  const { settings, locale } = useSettings();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ tripId: string; day?: string }>();
  const id = Number(params.tripId);
  const repos = useRepos();
  const cameraRef = useRef<CameraRef>(null);
  const sheetRef = useRef<BottomSheetHandle>(null);
  const { toast, show: showToast, hide: hideToast } = useToast();

  const [selectedDay, setSelectedDay] = useState<number | null | undefined>(params.day ? Number(params.day) : undefined);
  const [tab, setTab] = useState<Tab>('pois');
  const [modes, setModes] = useState<Record<number, TransportMode>>({});
  const [selection, setSelection] = useState<Selection>(null);
  const [showUser, setShowUser] = useState(false);
  const [pinning, setPinning] = useState<Poi | null>(null);

  const { data, reload } = useFocusData(async () => ({
    trip: await repos.trips.get(id),
    pois: await repos.pois.listByTrip(id),
    lodgings: await repos.lodgings.listByTrip(id),
  }));

  useEffect(() => {
    void repos.itinerary.getModes(id).then(setModes);
  }, [repos, id]);

  const trip = data?.trip ?? null;
  const pois = useMemo(() => data?.pois ?? [], [data]);
  const lodgings = useMemo(() => data?.lodgings ?? [], [data]);
  const located = useMemo(() => pois.filter((p) => p.coordinates), [pois]);
  const locatedLodgings = useMemo(() => lodgings.filter((l) => l.coordinates), [lodgings]);

  const status = trip ? tripStatus(trip, todayIso()) : null;
  const todayDay = status?.kind === 'ongoing' ? status.day : null;
  // Por omissão: o dia de hoje se a viagem está a decorrer; senão, todos.
  const day = selectedDay === undefined ? todayDay : selectedDay;

  const plan = useMemo(() => (trip ? planItinerary({ days: trip.days, pois, lodgings }) : undefined), [trip, pois, lodgings]);
  const routes = useDayRoutes(plan, modes, repos.itinerary);
  const areaPoints = useMemo(
    () => [...pois, ...lodgings].flatMap((x) => (x.coordinates ? [x.coordinates] : [])),
    [pois, lodgings],
  );
  const exploration = useExploration(id, areaPoints);
  const shadedLines = exploration.stats ? exploration.exploredLines : exploration.segments;

  const planned = day !== null && plan ? plan.days[day - 1] : undefined;
  const orderInDay = useMemo(() => {
    const m = new globalThis.Map<number, number>();
    planned?.stops.forEach((p, i) => m.set(p.id, i + 1));
    return m;
  }, [planned]);
  const visible = day === null ? located : located.filter((p) => orderInDay.has(p.id));
  const routeDays = plan ? plan.days.filter((d) => day === null || d.day === day) : [];

  const bounds = boundsOf([...located, ...locatedLodgings].map((x) => x.coordinates!));
  const initialView = useMemo<InitialViewState | undefined>(() => {
    if (!bounds) return undefined;
    const single = bounds[0] === bounds[2] && bounds[1] === bounds[3];
    return single ? { center: [bounds[0], bounds[1]], zoom: 14 } : { bounds, padding: MAP_PADDING };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data !== undefined]);

  if (!data) return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  if (!trip || !plan) return <EmptyState icon="alert-circle-outline" title={t('errors.notFound')} />;

  const tripParams = { tripId: String(id) };

  const fitTo = (coords: Coordinates[]) => {
    const b = boundsOf(coords);
    if (!b) return;
    if (b[0] === b[2] && b[1] === b[3]) cameraRef.current?.flyTo({ center: [b[0], b[1]], zoom: 15, duration: 700 });
    else cameraRef.current?.fitBounds(b, { padding: MAP_PADDING, duration: 700 });
  };

  const chooseDay = (d: number | null) => {
    haptics.select();
    setSelectedDay(d);
    setSelection(null);
    const pd = d !== null ? plan.days[d - 1] : undefined;
    if (pd && pd.waypoints.length) fitTo(pd.waypoints);
    else if (bounds) fitTo([...located, ...locatedLodgings].map((x) => x.coordinates!));
  };

  const locateMe = async () => {
    // A localização só é pedida quando o utilizador a quer usar (ver SPEC, secção 6).
    const { status: perm } = await Location.requestForegroundPermissionsAsync();
    if (perm !== 'granted') {
      Alert.alert(t('map.locateMe'), t('map.locationDenied'));
      return;
    }
    haptics.light();
    setShowUser(true);
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    cameraRef.current?.flyTo({ center: [pos.coords.longitude, pos.coords.latitude], zoom: 15, duration: 1200 });
  };

  const toggleExplore = () => {
    haptics.medium();
    void (exploration.isActiveHere ? exploration.stop() : exploration.start());
  };

  /* ----- Ações sobre os pontos (com aviso e «Anular») ----- */

  const actions: PoiActions = {
    onToggleVisited: async (poi) => {
      const next = !poi.visited;
      await repos.pois.setVisited(poi.id, next);
      if (next) haptics.success();
      else haptics.light();
      await reload();
      let subtitle: string | undefined;
      if (next) {
        const count = await repos.pois.countVisited();
        if (count < COLLECTOR_TARGET) {
          subtitle = t('trip.nextMedal', { count: COLLECTOR_TARGET - count, medal: t('achievements.medal.collector') });
        }
      }
      showToast({
        icon: next ? 'checkmark-circle' : 'arrow-undo',
        iconColor: next ? colors.explore : colors.warning,
        title: t(next ? 'trip.visitedToast' : 'trip.unvisitedToast', { name: poi.name }),
        subtitle,
        actionLabel: t('trip.undo'),
        onAction: async () => {
          await repos.pois.setVisited(poi.id, poi.visited);
          haptics.light();
          await reload();
        },
      });
    },
    onToggleFavorite: async (poi) => {
      haptics.light();
      await repos.pois.setFavorite(poi.id, !poi.favorite);
      await reload();
    },
    onPinDay: (poi) => setPinning(poi),
  };

  const pinTo = async (poi: Poi, pinned: number | null) => {
    setPinning(null);
    if (pinned === poi.pinnedDay) return;
    await repos.pois.setPinnedDay(poi.id, pinned);
    haptics.success();
    await reload();
    showToast({
      icon: pinned === null ? 'sparkles' : 'pin',
      iconColor: pinned === null ? colors.primary : dayColor(pinned),
      title: pinned === null ? t('trip.unpinnedToast', { name: poi.name }) : t('trip.pinnedToast', { name: poi.name, day: pinned }),
      actionLabel: t('trip.undo'),
      onAction: async () => {
        await repos.pois.setPinnedDay(poi.id, poi.pinnedDay);
        await reload();
      },
    });
  };

  const changeMode = async (d: number, mode: TransportMode | null) => {
    haptics.select();
    await repos.itinerary.setMode(trip.id, d, mode);
    setModes(await repos.itinerary.getModes(trip.id));
  };

  const selectedPoi = selection?.kind === 'poi' ? pois.find((p) => p.id === selection.id) : undefined;
  const selectedLodging = selection?.kind === 'lodging' ? lodgings.find((l) => l.id === selection.id) : undefined;
  const dates = trip.startDate
    ? `${formatDate(trip.startDate, locale)} – ${formatDate(endDate(trip.startDate, trip.days), locale)}`
    : t('common.days', { count: trip.days });
  const exploredLabel =
    exploration.isActiveHere || exploration.distanceM > 0
      ? `${
          exploration.stats
            ? `${t('explore.percent', { percent: new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(exploration.stats.percent) })} · `
            : ''
        }${formatDistance(exploration.stats ? exploration.stats.exploredM : exploration.distanceM, settings.units, locale)}`
      : null;

  /* ----- Cabeçalho do painel (sempre visível) ----- */

  const route = day !== null ? routes[day] : undefined;
  const dayStops = planned?.stops ?? [];
  const nextStop = dayStops.find((p) => !p.visited);
  const visitedAll = pois.filter((p) => p.visited).length;
  const ringProgress = planned ? (dayStops.length ? dayStops.filter((p) => p.visited).length / dayStops.length : 0) : pois.length ? visitedAll / pois.length : 0;
  const ringLabel = planned ? `${dayStops.filter((p) => p.visited).length}/${dayStops.length}` : `${visitedAll}/${pois.length}`;
  const mode = day !== null ? (modes[day] ?? planned?.suggestedMode ?? 'walking') : null;

  const sheetHeader = (
    <View style={{ paddingBottom: 14, gap: 14 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
        <DayPill label={t('trip.all')} selected={day === null} color={colors.text} onPress={() => chooseDay(null)} />
        {plan.days.map((d) => (
          <DayPill
            key={d.day}
            label={`${t('common.day', { n: d.day })}${d.day === todayDay ? ` · ${t('trip.today')}` : ''}`}
            sublabel={trip.startDate ? formatDate(dateForDay(trip.startDate, d.day), locale, { weekday: 'short' }) : undefined}
            selected={day === d.day}
            color={dayColor(d.day)}
            onPress={() => chooseDay(d.day)}
          />
        ))}
      </ScrollView>

      <View style={styles.summaryRow}>
        <ProgressRing
          progress={ringProgress}
          size={54}
          stroke={6}
          color={day !== null ? dayColor(day) : colors.primary}
          trackColor={colors.surfaceAlt}
          labelColor={colors.text}
          label={ringLabel}
          accessibilityLabel={t('trips.progress', { visited: planned ? dayStops.filter((p) => p.visited).length : visitedAll, total: planned ? dayStops.length : pois.length })}
        />
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={{ color: colors.text, fontFamily: fonts.display, fontSize: 18 }} numberOfLines={1}>
            {planned
              ? route
                ? `${formatDistance(route.distanceM, settings.units, locale)} · ${formatDuration(route.durationS)}`
                : dayStops.length
                  ? t('trip.summaryDay', { count: dayStops.length })
                  : t('itinerary.freeDay')
              : t('trip.summaryAll', { total: pois.length, visited: visitedAll })}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {mode && route && (
              <View style={[styles.modeTag, { backgroundColor: colors.primarySoft }]}>
                <Ionicons name={MODE_ICONS[mode]} size={13} color={colors.primary} />
                <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>{t(`itinerary.modes.${mode}`)}</Text>
              </View>
            )}
            <Text style={{ color: colors.textMuted, fontSize: 13, flex: 1 }} numberOfLines={1}>
              {planned
                ? nextStop
                  ? t('home.next', { name: nextStop.name })
                  : dayStops.length
                    ? t('home.dayDone')
                    : ''
                : dates}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.actionsRow}>
        <PressableScale
          onPress={toggleExplore}
          disabled={exploration.busy}
          accessibilityRole="button"
          accessibilityLabel={exploration.isActiveHere ? t('explore.stop') : t('explore.start')}
          style={[styles.exploreButton, { backgroundColor: exploration.isActiveHere ? colors.danger : colors.explore, opacity: exploration.busy ? 0.6 : 1 }]}
        >
          <Ionicons name={exploration.isActiveHere ? 'stop' : 'footsteps'} size={20} color={exploration.isActiveHere ? '#fff' : colors.exploreText} />
          <Text style={{ color: exploration.isActiveHere ? '#fff' : colors.exploreText, fontWeight: '800', fontSize: 16 }}>
            {exploration.isActiveHere ? t('explore.stop') : t('explore.start')}
          </Text>
        </PressableScale>
        <PressableScale
          onPress={() => sheetRef.current?.expand()}
          accessibilityRole="button"
          accessibilityLabel={t('trip.expand')}
          style={[styles.squareButton, { backgroundColor: colors.surfaceAlt }]}
        >
          <Ionicons name="list" size={22} color={colors.text} />
        </PressableScale>
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Map
        style={StyleSheet.absoluteFill}
        mapStyle={mapStyleFor(dark)}
        onPress={() => setSelection(null)}
        compass
        compassPosition={{ top: insets.top + 70, right: 12 }}
        attribution
        attributionPosition={{ top: insets.top + 70, left: 8 }}
        logo={false}
      >
        <Camera ref={cameraRef} initialViewState={initialView} />

        {exploration.area && (exploration.isActiveHere || exploration.distanceM > 0) && (
          <GeoJSONSource id="explore-area" data={areaOutline(exploration.area)}>
            <Layer
              type="line"
              id="explore-area-line"
              paint={{ 'line-color': colors.explore, 'line-width': 2, 'line-opacity': 0.6, 'line-dasharray': [2, 2] }}
            />
          </GeoJSONSource>
        )}

        {/* Ruas exploradas: traço largo e semitransparente que "pinta" as ruas por onde já passaste. */}
        {shadedLines.length > 0 && (
          <GeoJSONSource id="explored" data={{ type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: shadedLines } }}>
            <Layer
              type="line"
              id="explored-glow"
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{
                'line-color': colors.explore,
                'line-opacity': 0.28,
                'line-blur': 4,
                'line-width': ['interpolate', ['exponential', 2], ['zoom'], 12, 4, 15, 16, 18, 60],
              }}
            />
            <Layer
              type="line"
              id="explored-core"
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{ 'line-color': colors.explore, 'line-opacity': 0.75, 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1.5, 18, 5] }}
            />
          </GeoJSONSource>
        )}

        {routeDays.map((d) => {
          const r = routes[d.day];
          // Sem rota real (estimativa), liga as paragens em linha reta, a tracejado.
          const coordinates = r?.geometry ?? d.waypoints.map((w) => [w.longitude, w.latitude] as [number, number]);
          if (coordinates.length < 2) return null;
          return (
            <GeoJSONSource
              key={`route-${d.day}-${r?.estimated ? 'e' : 'r'}`}
              id={`route-${d.day}`}
              data={{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates } }}
            >
              <Layer
                type="line"
                id={`route-line-${d.day}`}
                layout={{ 'line-cap': 'round', 'line-join': 'round' }}
                paint={{
                  'line-color': dayColor(d.day),
                  'line-width': day === null ? 4 : 6,
                  'line-opacity': day === null ? 0.7 : 0.9,
                  ...(r && !r.estimated ? {} : { 'line-dasharray': [1, 2] }),
                }}
              />
            </GeoJSONSource>
          );
        })}

        {locatedLodgings.map((l) => (
          <Marker
            key={`l${l.id}`}
            id={`lodging-${l.id}`}
            lngLat={lngLat(l.coordinates!)}
            onPress={() => {
              haptics.select();
              setSelection({ kind: 'lodging', id: l.id });
            }}
          >
            <LodgingMarkerView selected={selection?.kind === 'lodging' && selection.id === l.id} />
          </Marker>
        ))}

        {visible.map((p) => (
          <Marker
            key={`p${p.id}`}
            id={`poi-${p.id}`}
            lngLat={lngLat(p.coordinates!)}
            onPress={() => {
              haptics.select();
              setSelection({ kind: 'poi', id: p.id });
            }}
          >
            <PoiMarkerView
              poi={p}
              selected={selection?.kind === 'poi' && selection.id === p.id}
              order={orderInDay.get(p.id)}
              orderColor={day !== null ? dayColor(day) : undefined}
            />
          </Marker>
        ))}

        {(showUser || exploration.isActiveHere) && <UserLocation accuracy heading />}
      </Map>

      {/* Barra de topo a flutuar */}
      <Animated.View entering={FadeIn.duration(250)} style={[styles.topBar, { top: insets.top + 8 }]}>
        <RoundButton icon="chevron-back" label={t('trip.back')} onPress={() => router.back()} />
        <View style={[styles.titlePill, shadow, { backgroundColor: colors.surface }]}>
          <Text style={{ color: colors.text, fontFamily: fonts.display, fontSize: 16 }} numberOfLines={1}>
            {trip.name}
          </Text>
          <Text style={{ color: colors.textMuted, fontSize: 12 }} numberOfLines={1}>
            {dates}
          </Text>
        </View>
        <RoundButton
          icon="sparkles"
          tint={colors.primary}
          label={t('agent.open')}
          onPress={() => router.push({ pathname: '/trips/[tripId]/agent', params: tripParams })}
        />
        <RoundButton
          icon="create-outline"
          label={t('trips.edit')}
          onPress={() => router.push({ pathname: '/trips/[tripId]/edit', params: tripParams })}
        />
      </Animated.View>

      {exploredLabel && (
        <Animated.View entering={FadeInUp.springify().damping(18)} style={[styles.explorePill, shadow, { top: insets.top + 66, backgroundColor: colors.surface }]}>
          {exploration.isActiveHere ? (
            <View style={[styles.recDot, { backgroundColor: colors.danger }]} />
          ) : (
            <Ionicons name="footsteps" size={14} color={colors.explore} />
          )}
          <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>{exploredLabel}</Text>
          {exploration.areaStatus === 'loading' && <ActivityIndicator size="small" color={colors.explore} />}
          {exploration.areaStatus === 'error' && (
            <IconButton icon="refresh" color={colors.warning} size={16} label={t('explore.retryStreets')} onPress={exploration.reloadArea} />
          )}
          {!exploration.isActiveHere && (
            <IconButton icon="trash-outline" color={colors.textMuted} size={16} label={t('explore.clear')} onPress={exploration.clear} />
          )}
        </Animated.View>
      )}

      <View style={[styles.mapButtons, { top: insets.top + (exploredLabel ? 112 : 70) }]}>
        <RoundButton icon="locate" tint={colors.primary} label={t('map.locateMe')} onPress={locateMe} />
        {bounds && (
          <RoundButton icon="scan-outline" tint={colors.primary} label={t('map.fitAll')} onPress={() => chooseDay(day)} />
        )}
      </View>

      {!bounds && (
        <View style={[styles.emptyCard, shadow, { top: insets.top + 130, backgroundColor: colors.surface }]}>
          <EmptyState icon="map-outline" title={t('map.empty')} hint={t('map.emptyHint')} />
        </View>
      )}

      <BottomSheet ref={sheetRef} header={sheetHeader} topOffset={insets.top + 60} expandLabel={t('trip.expand')}>
        <ScrollView contentContainerStyle={styles.sheetContent} keyboardShouldPersistTaps="handled">
          <SegmentedControl<Tab>
            value={tab}
            onChange={(v) => {
              haptics.select();
              setTab(v);
            }}
            options={[
              { value: 'pois', label: t('tripTabs.pois'), icon: 'location' },
              { value: 'days', label: t('tripTabs.days'), icon: 'calendar' },
              { value: 'lodgings', label: t('tripTabs.lodgings'), icon: 'bed' },
            ]}
          />
          <View style={styles.addRow}>
            <AddButton
              icon="add"
              label={t('trip.addPoi')}
              onPress={() => router.push({ pathname: '/trips/[tripId]/pois/new', params: tripParams })}
            />
            <AddButton
              icon="bed-outline"
              label={t('trip.addLodging')}
              onPress={() => router.push({ pathname: '/trips/[tripId]/lodgings/new', params: tripParams })}
            />
          </View>
          {tab === 'pois' && <PoisSection trip={trip} pois={pois} plan={plan} selectedDay={day} actions={actions} />}
          {tab === 'days' && (
            <DaysSection
              trip={trip}
              plan={plan}
              routes={routes}
              modes={modes}
              hasLocatedPois={located.length > 0}
              onChangeMode={changeMode}
              onShowDay={(d) => {
                sheetRef.current?.collapse();
                chooseDay(d);
              }}
            />
          )}
          {tab === 'lodgings' && <LodgingsSection trip={trip} lodgings={lodgings} />}
        </ScrollView>
      </BottomSheet>

      {selectedPoi && (
        <PoiCard
          poi={selectedPoi}
          lodgings={lodgings}
          bottom={insets.bottom + 12}
          onClose={() => setSelection(null)}
          onEdit={() =>
            router.push({ pathname: '/trips/[tripId]/pois/[poiId]', params: { tripId: String(id), poiId: String(selectedPoi.id) } })
          }
          onToggleFavorite={() => actions.onToggleFavorite(selectedPoi)}
          onToggleVisited={() => actions.onToggleVisited(selectedPoi)}
        />
      )}

      {selectedLodging && (
        <LodgingCard
          lodging={selectedLodging}
          bottom={insets.bottom + 12}
          onClose={() => setSelection(null)}
          onEdit={() =>
            router.push({
              pathname: '/trips/[tripId]/lodgings/[lodgingId]',
              params: { tripId: String(id), lodgingId: String(selectedLodging.id) },
            })
          }
        />
      )}

      <Toast toast={toast} onHide={hideToast} bottom={insets.bottom + (selection ? 190 : 16)} />

      <PinDayModal
        poi={pinning}
        days={trip.days}
        startDate={trip.startDate}
        onClose={() => setPinning(null)}
        onPick={(d) => pinning && void pinTo(pinning, d)}
      />
    </View>
  );
}

/* ---------- Peças pequenas ---------- */

function RoundButton({ icon, label, onPress, tint }: { icon: IconName; label: string; onPress: () => void; tint?: string }) {
  const { colors } = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      scaleTo={0.9}
      style={[styles.round, shadow, { backgroundColor: colors.surface }]}
    >
      <Ionicons name={icon} size={20} color={tint ?? colors.text} />
    </PressableScale>
  );
}

function DayPill({
  label,
  sublabel,
  selected,
  color,
  onPress,
}: {
  label: string;
  sublabel?: string;
  selected: boolean;
  color: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      style={[styles.pill, selected ? { backgroundColor: color } : { backgroundColor: colors.surfaceAlt }]}
    >
      {!selected && <View style={[styles.pillDot, { backgroundColor: color }]} />}
      <Text style={{ color: selected ? (color === colors.text ? colors.surface : '#fff') : colors.text, fontWeight: '700', fontSize: 14 }}>
        {label}
      </Text>
      {sublabel ? (
        <Text style={{ color: selected ? 'rgba(255,255,255,0.8)' : colors.textMuted, fontSize: 12 }}>{sublabel}</Text>
      ) : null}
    </PressableScale>
  );
}

function AddButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <PressableScale
      onPress={() => {
        haptics.light();
        onPress();
      }}
      accessibilityRole="button"
      style={[styles.addButton, { borderColor: colors.border }]}
    >
      <Ionicons name={icon} size={18} color={colors.primary} />
      <Text style={{ color: colors.primary, fontWeight: '700' }}>{label}</Text>
    </PressableScale>
  );
}

function PinDayModal({
  poi,
  days,
  startDate,
  onClose,
  onPick,
}: {
  poi: Poi | null;
  days: number;
  startDate: string | null;
  onClose: () => void;
  onPick: (day: number | null) => void;
}) {
  const { t } = useTranslation();
  const { colors, fonts } = useTheme();
  const { locale } = useSettings();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={poi !== null} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('trip.close')}>
        <Pressable style={[styles.modalCard, { backgroundColor: colors.surface, paddingBottom: insets.bottom + 18 }]}>
          <Text style={{ color: colors.text, fontFamily: fonts.display, fontSize: 18 }} numberOfLines={2}>
            {poi ? t('trip.pinTitle', { name: poi.name }) : ''}
          </Text>
          <View style={styles.modalGrid}>
            {Array.from({ length: days }, (_, i) => i + 1).map((d) => {
              const selected = poi?.pinnedDay === d;
              return (
                <PressableScale
                  key={d}
                  onPress={() => onPick(d)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  style={[styles.modalDay, { backgroundColor: selected ? dayColor(d) : colors.surfaceAlt, borderColor: dayColor(d) }]}
                >
                  <Text style={{ color: selected ? '#fff' : colors.text, fontWeight: '800' }}>{t('common.day', { n: d })}</Text>
                  {startDate && (
                    <Text style={{ color: selected ? 'rgba(255,255,255,0.85)' : colors.textMuted, fontSize: 12 }}>
                      {formatDate(dateForDay(startDate, d), locale, { weekday: 'short', day: 'numeric' })}
                    </Text>
                  )}
                </PressableScale>
              );
            })}
          </View>
          <PressableScale
            onPress={() => onPick(null)}
            accessibilityRole="button"
            style={[styles.unpin, { backgroundColor: poi?.pinnedDay === null ? colors.primarySoft : colors.surfaceAlt }]}
          >
            <Ionicons name="sparkles" size={18} color={colors.primary} />
            <Text style={{ color: colors.primary, fontWeight: '700' }}>{t('trip.unpin')}</Text>
          </PressableScale>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  topBar: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  titlePill: { flex: 1, height: 46, borderRadius: 23, paddingHorizontal: 16, justifyContent: 'center' },
  round: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  explorePill: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 12,
    paddingRight: 6,
    minHeight: 36,
    borderRadius: 999,
  },
  recDot: { width: 9, height: 9, borderRadius: 5 },
  mapButtons: { position: 'absolute', right: 12, gap: 10 },
  emptyCard: { position: 'absolute', left: 16, right: 16, borderRadius: 18 },
  pills: { gap: 8, paddingHorizontal: 16 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 38, borderRadius: 19 },
  pillDot: { width: 8, height: 8, borderRadius: 4 },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16 },
  modeTag: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  actionsRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 16 },
  exploreButton: { flex: 1, height: 52, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  squareButton: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  sheetContent: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40, gap: 14 },
  addRow: { flexDirection: 'row', gap: 10 },
  addButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  modalCard: { borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 20, gap: 16 },
  modalGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  modalDay: { width: '30%', flexGrow: 1, paddingVertical: 12, borderRadius: 14, alignItems: 'center', gap: 2, borderWidth: 2 },
  unpin: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 46, borderRadius: 14 },
});
