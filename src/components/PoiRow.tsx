import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CategoryIcon } from '@/components/CategoryIcon';
import { IconButton } from '@/components/ui';
import { CATEGORIES, FAVORITE_COLOR } from '@/domain/categories';
import type { Poi } from '@/domain/types';
import { useTheme } from '@/theme';

export function PoiRow({
  poi,
  onPress,
  onToggleFavorite,
  onToggleVisited,
  background,
  order,
  orderColor,
}: {
  poi: Poi;
  /** Cor de fundo (por omissão a das superfícies). */
  background?: string;
  /** Número da paragem no dia, se a lista estiver por dias. */
  order?: number;
  orderColor?: string;
  onPress: () => void;
  onToggleFavorite: () => void;
  onToggleVisited: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const cat = CATEGORIES[poi.category];

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: background ?? colors.surface,
          borderLeftColor: cat.color,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      {order !== undefined && (
        <View style={[styles.order, { borderColor: orderColor ?? colors.primary }]}>
          <Text style={{ color: orderColor ?? colors.primary, fontWeight: '800', fontSize: 12 }}>{order}</Text>
        </View>
      )}
      <CategoryIcon category={poi.category} visited={poi.visited} />
      <View style={styles.body}>
        <Text
          numberOfLines={1}
          style={[
            styles.name,
            { color: poi.visited ? colors.textMuted : colors.text },
            poi.visited && styles.visitedName,
          ]}
        >
          {poi.name}
        </Text>
        <View style={styles.meta}>
          <Text style={[styles.metaText, { color: cat.color }]}>{t(`categories.${poi.category}`)}</Text>
          {poi.pinnedDay !== null && (
            <View style={[styles.dayTag, { backgroundColor: colors.surfaceAlt }]}>
              <Ionicons name="pin" size={11} color={colors.textMuted} />
              <Text style={[styles.dayTagText, { color: colors.textMuted }]}>
                {t('common.day', { n: poi.pinnedDay })}
              </Text>
            </View>
          )}
        </View>
        {poi.address ? (
          <Text numberOfLines={1} style={[styles.address, { color: colors.textMuted }]}>
            {poi.address}
          </Text>
        ) : null}
      </View>
      <IconButton
        icon={poi.favorite ? 'star' : 'star-outline'}
        color={poi.favorite ? FAVORITE_COLOR : colors.textMuted}
        label={poi.favorite ? t('pois.removeFavorite') : t('pois.addFavorite')}
        onPress={onToggleFavorite}
      />
      <IconButton
        icon={poi.visited ? 'checkmark-circle' : 'ellipse-outline'}
        color={poi.visited ? colors.success : colors.textMuted}
        label={poi.visited ? t('pois.markNotVisited') : t('pois.markVisited')}
        onPress={onToggleVisited}
        size={26}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingLeft: 12,
    paddingRight: 6,
    borderRadius: 14,
    borderLeftWidth: 4,
  },
  body: { flex: 1, gap: 3 },
  name: { fontSize: 16, fontWeight: '600' },
  visitedName: { textDecorationLine: 'line-through' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  metaText: { fontSize: 13, fontWeight: '600' },
  dayTag: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  dayTagText: { fontSize: 12, fontWeight: '500' },
  address: { fontSize: 13 },
  order: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginRight: -4 },
});
