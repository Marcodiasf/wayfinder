import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { Chip, type IconName } from '@/components/ui';
import { CATEGORIES, CATEGORY_IDS, FAVORITE_COLOR, type CategoryId } from '@/domain/categories';
import { isFilterActive, EMPTY_FILTER, type PoiFilter } from '@/domain/filters';
import { useTheme } from '@/theme';

/** Barra de pesquisa e filtros da lista de pontos (o mapa da Fase 2 vai reutilizar o mesmo `PoiFilter`). */
export function PoiFilterBar({
  filter,
  onChange,
  days,
  showSearch = true,
  hideDays = false,
}: {
  filter: PoiFilter;
  onChange: (f: PoiFilter) => void;
  days: number;
  /** No mapa a pesquisa por texto fica escondida para não tapar o mapa. */
  showSearch?: boolean;
  /** Esconde a linha dos dias (no painel da viagem o dia escolhe-se em cima). */
  hideDays?: boolean;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const set = (patch: Partial<PoiFilter>) => onChange({ ...filter, ...patch });
  const toggleCategory = (id: CategoryId) =>
    set({
      categories: filter.categories.includes(id) ? filter.categories.filter((c) => c !== id) : [...filter.categories, id],
    });

  return (
    <View style={styles.wrap}>
      {showSearch && (
      <View style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Ionicons name="search" size={18} color={colors.textMuted} />
        <TextInput
          value={filter.query}
          onChangeText={(query) => set({ query })}
          placeholder={t('pois.search')}
          placeholderTextColor={colors.textMuted}
          style={[styles.searchInput, { color: colors.text }]}
          clearButtonMode="while-editing"
        />
        {isFilterActive(filter) && (
          <Ionicons
            name="close-circle"
            size={20}
            color={colors.textMuted}
            onPress={() => onChange(EMPTY_FILTER)}
            accessibilityLabel={t('filters.clear')}
          />
        )}
      </View>
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        <Chip
          label={t('filters.favorites')}
          icon="star"
          color={FAVORITE_COLOR}
          selected={filter.favoritesOnly}
          onPress={() => set({ favoritesOnly: !filter.favoritesOnly })}
        />
        <Chip
          label={t('filters.notVisited')}
          icon="ellipse-outline"
          selected={filter.visited === 'notVisited'}
          onPress={() => set({ visited: filter.visited === 'notVisited' ? 'all' : 'notVisited' })}
        />
        <Chip
          label={t('filters.visited')}
          icon="checkmark-circle"
          color={colors.success}
          selected={filter.visited === 'visited'}
          onPress={() => set({ visited: filter.visited === 'visited' ? 'all' : 'visited' })}
        />
        <View style={[styles.divider, { backgroundColor: colors.border }]} />
        {CATEGORY_IDS.map((id) => (
          <Chip
            key={id}
            label={t(`categories.${id}`)}
            icon={CATEGORIES[id].icon as IconName}
            color={CATEGORIES[id].color}
            selected={filter.categories.includes(id)}
            onPress={() => toggleCategory(id)}
          />
        ))}
      </ScrollView>

      {days > 1 && !hideDays && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          <Chip label={t('common.all')} selected={filter.day === 'all'} onPress={() => set({ day: 'all' })} />
          {Array.from({ length: days }, (_, i) => i + 1).map((d) => (
            <Chip
              key={d}
              label={t('common.day', { n: d })}
              icon="pin"
              selected={filter.day === d}
              onPress={() => set({ day: filter.day === d ? 'all' : d })}
            />
          ))}
          <Chip
            label={t('filters.unpinned')}
            selected={filter.day === 'unpinned'}
            onPress={() => set({ day: filter.day === 'unpinned' ? 'all' : 'unpinned' })}
          />
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10, paddingBottom: 4 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  searchInput: { flex: 1, fontSize: 16, paddingVertical: 10 },
  row: { gap: 8, alignItems: 'center' },
  divider: { width: 1, height: 22, marginHorizontal: 2 },
});
