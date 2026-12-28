import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';

import type { IconName } from '@/components/ui';
import { CATEGORIES, type CategoryId } from '@/domain/categories';

/**
 * Símbolo circular da categoria. Quando o ponto está visitado, fica esbatido com um visto.
 * O mesmo aspeto será usado nos marcadores do mapa (Fase 2).
 */
export function CategoryIcon({
  category,
  size = 40,
  visited = false,
}: {
  category: CategoryId;
  size?: number;
  visited?: boolean;
}) {
  const { color, icon } = CATEGORIES[category];
  return (
    <View style={{ width: size, height: size }}>
      <View
        style={[
          styles.circle,
          { width: size, height: size, borderRadius: size / 2, backgroundColor: color, opacity: visited ? 0.45 : 1 },
        ]}
      >
        <Ionicons name={icon as IconName} size={size * 0.5} color="#fff" />
      </View>
      {visited && (
        <View style={[styles.check, { width: size * 0.45, height: size * 0.45, borderRadius: size }]}>
          <Ionicons name="checkmark" size={size * 0.32} color="#fff" />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center' },
  check: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    backgroundColor: '#16A34A',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#fff',
  },
});
