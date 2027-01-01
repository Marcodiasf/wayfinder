import Ionicons from '@expo/vector-icons/Ionicons';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import ReanimatedSwipeable, { SwipeDirection, type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { PoiRow } from '@/components/PoiRow';
import type { Poi } from '@/domain/types';
import { useTheme } from '@/theme';
import { haptics } from '@/utils/haptics';

/**
 * Linha de ponto com gestos: deslizar para a direita marca/desmarca visitado;
 * para a esquerda abre a escolha do dia. A linha volta sempre ao lugar.
 */
export function SwipePoiRow({
  poi,
  order,
  orderColor,
  onPress,
  onToggleFavorite,
  onToggleVisited,
  onPinDay,
}: {
  poi: Poi;
  order?: number;
  orderColor?: string;
  onPress: () => void;
  onToggleFavorite: () => void;
  onToggleVisited: () => void;
  onPinDay: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const ref = useRef<SwipeableMethods>(null);

  return (
    <ReanimatedSwipeable
      ref={ref}
      friction={1.6}
      leftThreshold={70}
      rightThreshold={70}
      overshootFriction={8}
      containerStyle={styles.container}
      onSwipeableWillOpen={() => haptics.medium()}
      onSwipeableOpen={(direction) => {
        ref.current?.close();
        if (direction === SwipeDirection.RIGHT) onToggleVisited();
        else onPinDay();
      }}
      renderLeftActions={(progress) => (
        <Action
          progress={progress}
          side="left"
          color={poi.visited ? colors.warning : colors.explore}
          textColor={poi.visited ? '#fff' : colors.exploreText}
          icon={poi.visited ? 'arrow-undo' : 'checkmark-circle'}
          label={poi.visited ? t('pois.markNotVisited') : t('pois.visited')}
        />
      )}
      renderRightActions={(progress) => (
        <Action progress={progress} side="right" color={colors.primary} textColor="#fff" icon="calendar" label={t('trip.pinDay')} />
      )}
    >
      <PoiRow
        poi={poi}
        order={order}
        orderColor={orderColor}
        background={colors.surfaceAlt}
        onPress={onPress}
        onToggleFavorite={onToggleFavorite}
        onToggleVisited={onToggleVisited}
      />
    </ReanimatedSwipeable>
  );
}

function Action({
  progress,
  side,
  color,
  textColor,
  icon,
  label,
}: {
  progress: SharedValue<number>;
  side: 'left' | 'right';
  color: string;
  textColor: string;
  icon: 'checkmark-circle' | 'arrow-undo' | 'calendar';
  label: string;
}) {
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.4, 1], [0, 0.6, 1]),
    transform: [{ scale: interpolate(progress.value, [0, 1], [0.7, 1], 'clamp') }],
  }));
  return (
    <View style={[styles.action, { backgroundColor: color, alignItems: side === 'left' ? 'flex-start' : 'flex-end' }]}>
      <Animated.View style={[styles.actionInner, style]}>
        <Ionicons name={icon} size={22} color={textColor} />
        <Text style={{ color: textColor, fontWeight: '800', fontSize: 13 }} numberOfLines={1}>
          {label}
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { borderRadius: 14 },
  action: { width: 150, justifyContent: 'center', paddingHorizontal: 18, borderRadius: 14 },
  actionInner: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
