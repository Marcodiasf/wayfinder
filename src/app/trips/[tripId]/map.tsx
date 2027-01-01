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
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CategoryIcon } from '@/components/CategoryIcon';
import { LodgingMarkerView, PoiMarkerView } from '@/components/map/Markers';
import { PoiFilterBar } from '@/components/trip/PoiFilterBar';
import { EmptyState, IconButton, shadow } from '@/components/ui';
import { lodgingForDay } from '@/db/repositories/lodgings';
import { useRepos } from '@/db/useRepos';
import { CATEGORIES, FAVORITE_COLOR } from '@/domain/categories';
import { EMPTY_FILTER, filterPois, type PoiFilter } from '@/domain/filters';
import { boundsOf, distanceMeters } from '@/domain/geo';
import { planItinerary, type TransportMode } from '@/domain/itinerary';
import type { Coordinates, Lodging, Poi } from '@/domain/types';
import { formatDistance, formatDuration } from '@/domain/units';
import { useDayRoutes } from '@/hooks/useDayRoutes';
import { useExploration } from '@/hooks/useExploration';
import { useFocusData } from '@/hooks/useFocusData';
import { mapStyleFor } from '@/services/mapStyle';
import { useSettings } from '@/settings/SettingsProvider';
import { useTheme } from '@/theme';
import { dayColor } from '@/theme/dayColors';

type Selection = { kind: 'poi'; id: number } | { kind: 'lodging'; id: number } | null;

/** Cor das ruas exploradas (distinta das cores dos dias). */
const EXPLORED_COLOR = '#16A34A';

/** Contorno da zona da viagem (onde se calcula a percentagem explorada). */
function areaOutline([w, s, e, n]: [number, number, number, number]) {
  return {
    type: 'Feature' as const,
    properties: {},
    geometry: { type: 'LineString' as const, coordinates: [[w, s], [e, s], [e, n], [w, n], [w, s]] },
  };
}

const lngLat = (c: Coordinates): [number, number] => [c.longitude, c.latitude];

export default function TripMapScreen() {
  const { t } = useTranslation();
  const { colors, dark } = useTheme();
  const { settings, locale } = useSettings();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ tripId: string; day?: string }>();
  const id = Number(params.tripId);
  const repos = useRepos();
  const cameraRef = useRef<CameraRef>(null);
  // Vindo de "Ver no mapa" num dia do roteiro, abre já filtrado nesse dia.
  const [filter, setFilter] = useState<PoiFilter>(() =>
    params.day ? { ...EMPTY_FILTER, day: Number(params.day) } : EMPTY_FILTER,
  );
  const [modes, setModes] = useState<Record<number, TransportMode>>({});
  const [selection, setSelection] = useState<Selection>(null);
  const [showUser, setShowUser] = useState(false);

  const { data, reload } = useFocusData(async () => ({
    trip: await repos.trips.get(id),
    pois: await repos.pois.listByTrip(id),
    lodgings: await repos.lodgings.listByTrip(id),
  }));

  useEffect(() => {
    void repos.itinerary.getModes(id).then(setModes);
  }, [repos, id]);

  const pois = useMemo(() => data?.pois ?? [], [data]);
  const lodgings = useMemo(() => data?.lodgings ?? [], [data]);
  const located = useMemo(() => pois.filter((p) => p.coordinates), [pois]);

  // Roteiro: no mapa, o filtro de dia mostra as paragens planeadas para esse dia (fixadas ou não).
  const plan = useMemo(
    () => (data?.trip ? planItinerary({ days: data.trip.days, pois, lodgings }) : undefined),
    [data, pois, lodgings],
  );
  const routes = useDayRoutes(plan, modes, repos.itinerary);
  const areaPoints = useMemo(
    () => [...pois, ...lodgings].flatMap((x) => (x.coordinates ? [x.coordinates] : [])),
    [pois, lodgings],
  );
  const exploration = useExploration(id, areaPoints);
  // Com as ruas da zona carregadas, o sombreado segue as ruas reais; senão, o traço do GPS.
  const shadedLines = exploration.stats ? exploration.exploredLines : exploration.segments;
  const selectedDay = typeof filter.day === 'number' ? filter.day : null;
  const orderInDay = useMemo(() => {
    const m = new globalThis.Map<number, number>();
    if (plan && selectedDay) plan.days[selectedDay - 1]?.stops.forEach((p, i) => m.set(p.id, i + 1));
    return m;
  }, [plan, selectedDay]);
  const visible = useMemo(() => {
    if (selectedDay === null) return filterPois(located, filter);
    return filterPois(located, { ...filter, day: 'all' }).filter((p) => orderInDay.has(p.id));
  }, [located, filter, selectedDay, orderInDay]);
  const routeDays = plan
    ? plan.days.filter((d) => (selectedDay === null ? filter.day === 'all' : d.day === selectedDay))
    : [];
  const locatedLodgings = useMemo(() => lodgings.filter((l) => l.coordinates), [lodgings]);

  const allCoords = useMemo(
    () => [...located, ...locatedLodgings].map((x) => x.coordinates!),
    [located, locatedLodgings],
  );
  const bounds = boundsOf(allCoords);

  // Vista inicial: enquadra tudo o que tem localização (calculada uma vez, quando os dados chegam).
  const initialView = useMemo<InitialViewState | undefined>(() => {
    if (!bounds) return undefined;
    const single = bounds[0] === bounds[2] && bounds[1] === bounds[3];
    return single
      ? { center: [bounds[0], bounds[1]], zoom: 14 }
      : { bounds, padding: { top: 140, right: 50, bottom: 160, left: 50 } };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data !== undefined]);

  if (!data) return null;
  const { trip } = data;
  if (!trip) return <EmptyState icon="alert-circle-outline" title={t('errors.notFound')} />;

  const fitAll = () => {
    if (!bounds) return;
    cameraRef.current?.fitBounds(bounds, { padding: { top: 140, right: 50, bottom: 160, left: 50 }, duration: 600 });
  };

  const locateMe = async () => {
    // A localização só é pedida quando o utilizador a quer usar (ver SPEC, secção 6).
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(t('map.locateMe'), t('map.locationDenied'));
      return;
    }
    setShowUser(true);
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    cameraRef.current?.flyTo({ center: [pos.coords.longitude, pos.coords.latitude], zoom: 15, duration: 1200 });
  };

  const selectedPoi = selection?.kind === 'poi' ? pois.find((p) => p.id === selection.id) : undefined;
  const selectedLodging = selection?.kind === 'lodging' ? lodgings.find((l) => l.id === selection.id) : undefined;
  const missing = pois.length - located.length;

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen
        options={{
          title: trip.name,
          headerRight: () => (
            <IconButton
              icon="sparkles-outline"
              color={colors.primary}
              label={t('agent.open')}
              onPress={() => router.push({ pathname: '/trips/[tripId]/agent', params: { tripId: String(id) } })}
            />
          ),
        }}
      />
      <Map
        style={StyleSheet.absoluteFill}
        mapStyle={mapStyleFor(dark)}
        onPress={() => setSelection(null)}
        compass
        compassPosition={{ top: 130, right: 12 }}
        attribution
        attributionPosition={{ bottom: 8 + insets.bottom, left: 8 }}
        logo={false}
      >
        <Camera ref={cameraRef} initialViewState={initialView} />

        {/* Ruas exploradas: traço largo e semitransparente que "pinta" as zonas por onde já passaste. */}
        {exploration.area && (exploration.isActiveHere || exploration.distanceM > 0) && (
          <GeoJSONSource id="explore-area" data={areaOutline(exploration.area)}>
            <Layer
              type="line"
              id="explore-area-line"
              paint={{ 'line-color': EXPLORED_COLOR, 'line-width': 2, 'line-opacity': 0.6, 'line-dasharray': [2, 2] }}
            />
          </GeoJSONSource>
        )}

        {shadedLines.length > 0 && (
          <GeoJSONSource
            id="explored"
            data={{ type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: shadedLines } }}
          >
            <Layer
              type="line"
              id="explored-glow"
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{
                'line-color': EXPLORED_COLOR,
                'line-opacity': 0.28,
                'line-blur': 4,
                // Largura em píxeis que cresce com o zoom, para cobrir a largura da rua.
                'line-width': ['interpolate', ['exponential', 2], ['zoom'], 12, 4, 15, 16, 18, 60],
              }}
            />
            <Layer
              type="line"
              id="explored-core"
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{
                'line-color': EXPLORED_COLOR,
                'line-opacity': 0.7,
                'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1.5, 18, 5],
              }}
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
                  'line-width': 5,
                  'line-opacity': 0.85,
                  ...(r && !r.estimated ? {} : { 'line-dasharray': [1, 2] }),
                }}
              />
            </GeoJSONSource>
          );
        })}

        {locatedLodgings.map((l) => (
          <Marker key={`l${l.id}`} id={`lodging-${l.id}`} lngLat={lngLat(l.coordinates!)} onPress={() => setSelection({ kind: 'lodging', id: l.id })}>
            <LodgingMarkerView selected={selection?.kind === 'lodging' && selection.id === l.id} />
          </Marker>
        ))}

        {visible.map((p) => (
          <Marker key={`p${p.id}`} id={`poi-${p.id}`} lngLat={lngLat(p.coordinates!)} onPress={() => setSelection({ kind: 'poi', id: p.id })}>
            <PoiMarkerView
              poi={p}
              selected={selection?.kind === 'poi' && selection.id === p.id}
              order={orderInDay.get(p.id)}
              orderColor={selectedDay ? dayColor(selectedDay) : undefined}
            />
          </Marker>
        ))}

        {(showUser || exploration.isActiveHere) && <UserLocation accuracy heading />}
      </Map>

      {/* Filtros (os mesmos da lista) */}
      <View style={[styles.filters, { backgroundColor: colors.background + 'EE' }]}>
        <PoiFilterBar filter={filter} onChange={setFilter} days={trip.days} showSearch={false} />
      </View>

      {/* Botões flutuantes */}
      <View style={[styles.fabs, { bottom: insets.bottom + (selection ? 190 : 90) }]}>
        <Pressable
          onPress={exploration.isActiveHere ? exploration.stop : exploration.start}
          disabled={exploration.busy}
          accessibilityRole="button"
          accessibilityLabel={exploration.isActiveHere ? t('explore.stop') : t('explore.start')}
          style={({ pressed }) => [
            styles.exploreButton,
            shadow,
            {
              backgroundColor: exploration.isActiveHere ? colors.danger : EXPLORED_COLOR,
              opacity: exploration.busy ? 0.6 : pressed ? 0.85 : 1,
            },
          ]}
        >
          <Ionicons name={exploration.isActiveHere ? 'stop' : 'footsteps'} size={20} color="#fff" />
          <Text style={styles.exploreText}>{exploration.isActiveHere ? t('explore.stop') : t('explore.start')}</Text>
        </Pressable>
        <MapButton icon="locate" label={t('map.locateMe')} onPress={locateMe} />
        {bounds && <MapButton icon="scan-outline" label={t('map.fitAll')} onPress={fitAll} />}
      </View>

      {(exploration.isActiveHere || exploration.distanceM > 0) && (
        <View style={[styles.explorePill, shadow, { backgroundColor: colors.surface }]}>
          {exploration.isActiveHere && <View style={[styles.recDot, { backgroundColor: colors.danger }]} />}
          <Text style={{ color: colors.text, fontWeight: '600', fontSize: 13 }}>
            {exploration.isActiveHere ? `${t('explore.recording')} · ` : ''}
            {exploration.stats
              ? `${t('explore.percent', { percent: new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(exploration.stats.percent) })} · `
              : ''}
            {t('explore.explored', {
              distance: formatDistance(exploration.stats ? exploration.stats.exploredM : exploration.distanceM, settings.units, locale),
            })}
          </Text>
          {exploration.areaStatus === 'loading' && <ActivityIndicator size="small" color={EXPLORED_COLOR} />}
          {exploration.areaStatus === 'error' && (
            <IconButton icon="refresh" color={colors.warning} size={16} label={t('explore.retryStreets')} onPress={exploration.reloadArea} />
          )}
          {!exploration.isActiveHere && (
            <IconButton icon="trash-outline" color={colors.textMuted} size={16} label={t('explore.clear')} onPress={exploration.clear} />
          )}
        </View>
      )}

      {!bounds && (
        <View style={[styles.emptyCard, shadow, { backgroundColor: colors.surface }]}>
          <EmptyState icon="map-outline" title={t('map.empty')} hint={t('map.emptyHint')} />
        </View>
      )}

      {selectedDay !== null && routes[selectedDay] && !selection && (
        <View style={[styles.daySummary, shadow, { backgroundColor: colors.surface, bottom: insets.bottom + 36 }]}>
          <View style={[styles.dayDot, { backgroundColor: dayColor(selectedDay) }]} />
          <Text style={{ color: colors.text, fontWeight: '700' }}>
            {t('common.day', { n: selectedDay })} · {formatDistance(routes[selectedDay].distanceM, settings.units, locale)} ·{' '}
            {formatDuration(routes[selectedDay].durationS)} · {t(`itinerary.modes.${routes[selectedDay].mode}`)}
            {routes[selectedDay].estimated ? ` (${t('itinerary.estimate')})` : ''}
          </Text>
        </View>
      )}

      {missing > 0 && bounds && !selection && selectedDay === null && (
        <View style={[styles.missing, shadow, { backgroundColor: colors.surface, bottom: insets.bottom + 36 }]}>
          <Ionicons name="alert-circle-outline" size={16} color={colors.warning} />
          <Text style={{ color: colors.text, fontSize: 13 }}>{t('map.missing', { count: missing })}</Text>
        </View>
      )}

      {selectedPoi && (
        <PoiCard
          poi={selectedPoi}
          lodgings={lodgings}
          bottom={insets.bottom + 12}
          onClose={() => setSelection(null)}
          onEdit={() =>
            router.push({ pathname: '/trips/[tripId]/pois/[poiId]', params: { tripId: String(id), poiId: String(selectedPoi.id) } })
          }
          onToggleFavorite={async () => {
            await repos.pois.setFavorite(selectedPoi.id, !selectedPoi.favorite);
            await reload();
          }}
          onToggleVisited={async () => {
            await repos.pois.setVisited(selectedPoi.id, !selectedPoi.visited);
            await reload();
          }}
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
    </View>
  );
}

function MapButton({ icon, label, onPress }: { icon: 'locate' | 'scan-outline'; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.mapButton, shadow, { backgroundColor: colors.surface, opacity: pressed ? 0.8 : 1 }]}
    >
      <Ionicons name={icon} size={22} color={colors.primary} />
    </Pressable>
  );
}

/** Lodging que serve de base para o ponto: o do dia fixado ou, se não houver, o mais próximo. */
function baseLodging(poi: Poi, lodgings: Lodging[]): Lodging | null {
  const located = lodgings.filter((l) => l.coordinates);
  if (!poi.coordinates || !located.length) return null;
  if (poi.pinnedDay !== null) {
    const ofDay = lodgingForDay(located, poi.pinnedDay);
    if (ofDay) return ofDay;
  }
  return located.reduce((best, l) =>
    distanceMeters(poi.coordinates!, l.coordinates!) < distanceMeters(poi.coordinates!, best.coordinates!) ? l : best,
  );
}

function PoiCard({
  poi,
  lodgings,
  bottom,
  onClose,
  onEdit,
  onToggleFavorite,
  onToggleVisited,
}: {
  poi: Poi;
  lodgings: Lodging[];
  bottom: number;
  onClose: () => void;
  onEdit: () => void;
  onToggleFavorite: () => void;
  onToggleVisited: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { settings, locale } = useSettings();
  const base = baseLodging(poi, lodgings);
  const distance =
    base && poi.coordinates && base.coordinates
      ? formatDistance(distanceMeters(poi.coordinates, base.coordinates), settings.units, locale)
      : null;

  return (
    <View style={[styles.card, shadow, { backgroundColor: colors.surface, bottom }]}>
      <View style={styles.cardHeader}>
        <CategoryIcon category={poi.category} visited={poi.visited} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={1}>
            {poi.name}
          </Text>
          <Text style={{ color: CATEGORIES[poi.category].color, fontWeight: '600', fontSize: 13 }}>
            {t(`categories.${poi.category}`)}
            {poi.pinnedDay !== null ? `  ·  ${t('common.day', { n: poi.pinnedDay })}` : ''}
          </Text>
        </View>
        <IconButton icon="close" color={colors.textMuted} label={t('map.close')} onPress={onClose} />
      </View>
      {poi.address ? <Text style={{ color: colors.textMuted }} numberOfLines={2}>{poi.address}</Text> : null}
      {distance && base && (
        <View style={styles.cardLine}>
          <Ionicons name="bed-outline" size={15} color={colors.textMuted} />
          <Text style={{ color: colors.textMuted }}>{t('map.fromLodging', { distance, lodging: base.name })}</Text>
        </View>
      )}
      <View style={styles.cardActions}>
        <CardAction
          icon={poi.favorite ? 'star' : 'star-outline'}
          color={poi.favorite ? FAVORITE_COLOR : colors.textMuted}
          label={t('pois.favorite')}
          onPress={onToggleFavorite}
        />
        <CardAction
          icon={poi.visited ? 'checkmark-circle' : 'ellipse-outline'}
          color={poi.visited ? colors.success : colors.textMuted}
          label={t('pois.visited')}
          onPress={onToggleVisited}
        />
        <CardAction icon="create-outline" color={colors.primary} label={t('common.edit')} onPress={onEdit} />
      </View>
    </View>
  );
}

function LodgingCard({ lodging, bottom, onClose, onEdit }: { lodging: Lodging; bottom: number; onClose: () => void; onEdit: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={[styles.card, shadow, { backgroundColor: colors.surface, bottom }]}>
      <View style={styles.cardHeader}>
        <LodgingMarkerView selected={false} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={1}>
            {lodging.name}
          </Text>
          <Text style={{ color: colors.textMuted, fontSize: 13 }}>
            {t('map.lodging')} ·{' '}
            {lodging.fromDay === lodging.toDay
              ? t('lodgings.singleDay', { n: lodging.fromDay })
              : t('lodgings.range', { from: lodging.fromDay, to: lodging.toDay })}
          </Text>
        </View>
        <IconButton icon="close" color={colors.textMuted} label={t('map.close')} onPress={onClose} />
      </View>
      {lodging.address ? <Text style={{ color: colors.textMuted }}>{lodging.address}</Text> : null}
      <View style={styles.cardActions}>
        <CardAction icon="create-outline" color={colors.primary} label={t('common.edit')} onPress={onEdit} />
      </View>
    </View>
  );
}

function CardAction({
  icon,
  color,
  label,
  onPress,
}: {
  icon: 'star' | 'star-outline' | 'checkmark-circle' | 'ellipse-outline' | 'create-outline';
  color: string;
  label: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.cardAction, { backgroundColor: colors.surfaceAlt, opacity: pressed ? 0.7 : 1 }]}
    >
      <Ionicons name={icon} size={20} color={color} />
      <Text style={{ color: colors.text, fontWeight: '600', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  filters: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 12, paddingTop: 10 },
  fabs: { position: 'absolute', right: 12, gap: 10, alignItems: 'flex-end' },
  exploreButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: 46,
    borderRadius: 23,
    alignSelf: 'flex-end',
  },
  exploreText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  explorePill: {
    position: 'absolute',
    top: 118,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 12,
    paddingRight: 6,
    minHeight: 34,
    borderRadius: 999,
  },
  recDot: { width: 9, height: 9, borderRadius: 5 },
  mapButton: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  emptyCard: { position: 'absolute', left: 16, right: 16, top: 160, borderRadius: 18 },
  daySummary: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
  },
  dayDot: { width: 10, height: 10, borderRadius: 5 },
  missing: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  card: { position: 'absolute', left: 12, right: 12, borderRadius: 18, padding: 14, gap: 8 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardTitle: { fontSize: 17, fontWeight: '700' },
  cardLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardActions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  cardAction: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
  },
});
