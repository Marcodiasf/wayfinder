import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, Text, View } from 'react-native';

import { CategoryIcon } from '@/components/CategoryIcon';
import { FAVORITE_COLOR } from '@/domain/categories';
import type { Poi } from '@/domain/types';

/** Marcador de ponto de interesse: símbolo da categoria, estrela se favorito, esbatido se visitado. */
export function PoiMarkerView({
  poi,
  selected,
  order,
  orderColor,
}: {
  poi: Poi;
  selected: boolean;
  /** Número da paragem no dia (quando se vê um dia do roteiro). */
  order?: number;
  orderColor?: string;
}) {
  const size = selected ? 44 : 34;
  return (
    <View style={[styles.ring, { borderRadius: size }, selected && styles.ringSelected]}>
      <CategoryIcon category={poi.category} size={size} visited={poi.visited} />
      {order !== undefined && (
        <View style={[styles.order, { backgroundColor: orderColor ?? '#0F172A' }]}>
          <Text style={styles.orderText}>{order}</Text>
        </View>
      )}
      {poi.favorite && (
        <View style={styles.star}>
          <Ionicons name="star" size={11} color="#fff" />
        </View>
      )}
    </View>
  );
}

/** Marcador de alojamento: quadrado escuro com uma cama, distinto dos pontos. */
export function LodgingMarkerView({ selected }: { selected: boolean }) {
  const size = selected ? 42 : 34;
  return (
    <View style={[styles.lodging, { width: size, height: size }, selected && styles.ringSelected]}>
      <Ionicons name="bed" size={size * 0.5} color="#fff" />
    </View>
  );
}

const styles = StyleSheet.create({
  ring: {
    borderWidth: 2,
    borderColor: '#fff',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 4,
  },
  ringSelected: { borderWidth: 3 },
  star: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: FAVORITE_COLOR,
    borderWidth: 2,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  order: {
    position: 'absolute',
    bottom: -6,
    left: -6,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 4,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  lodging: {
    borderRadius: 10,
    backgroundColor: '#0F172A',
    borderWidth: 2,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
});
