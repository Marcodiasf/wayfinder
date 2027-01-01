import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';

import { CategoryIcon } from '@/components/CategoryIcon';
import { LodgingMarkerView } from '@/components/map/Markers';
import { IconButton, shadow } from '@/components/ui';
import { lodgingForDay } from '@/db/repositories/lodgings';
import { CATEGORIES, FAVORITE_COLOR } from '@/domain/categories';
import { distanceMeters } from '@/domain/geo';
import type { Lodging, Poi } from '@/domain/types';
import { formatDistance } from '@/domain/units';
import { useSettings } from '@/settings/SettingsProvider';
import { useTheme } from '@/theme';

/* Cartões que aparecem ao tocar num marcador do mapa. */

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

export function PoiCard({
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
    <Animated.View entering={FadeInDown.springify().damping(18)} exiting={FadeOutDown.duration(150)} style={[styles.card, shadow, { backgroundColor: colors.surface, bottom }]}>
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
    </Animated.View>
  );
}

export function LodgingCard({ lodging, bottom, onClose, onEdit }: { lodging: Lodging; bottom: number; onClose: () => void; onEdit: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Animated.View entering={FadeInDown.springify().damping(18)} exiting={FadeOutDown.duration(150)} style={[styles.card, shadow, { backgroundColor: colors.surface, bottom }]}>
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
    </Animated.View>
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
