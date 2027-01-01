import { forwardRef, useImperativeHandle, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { useTheme } from '@/theme';
import { haptics } from '@/utils/haptics';

export interface BottomSheetHandle {
  expand: () => void;
  collapse: () => void;
}

const SPRING = { damping: 22, stiffness: 220, mass: 0.9 };

/**
 * Painel que desliza por cima do mapa, com duas posições: recolhido (só o cabeçalho)
 * e aberto (quase o ecrã inteiro). Arrasta-se pelo cabeçalho; o conteúdo por baixo
 * faz scroll normalmente.
 */
export const BottomSheet = forwardRef<
  BottomSheetHandle,
  { header: ReactNode; children: ReactNode; topOffset: number; onChange?: (expanded: boolean) => void; expandLabel: string }
>(function BottomSheet({ header, children, topOffset, onChange, expandLabel }, ref) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { height: screenH } = useWindowDimensions();
  const sheetH = screenH - topOffset;
  const [headerH, setHeaderH] = useState(0);

  // y = deslocamento para baixo: 0 é aberto; maxY é recolhido.
  const maxY = useSharedValue(sheetH);
  const y = useSharedValue(sheetH);
  const start = useSharedValue(0);
  const [expanded, setExpanded] = useState(false);

  const notify = (open: boolean) => {
    setExpanded(open);
    haptics.select();
    onChange?.(open);
  };

  const snapTo = (open: boolean) => {
    y.value = withSpring(open ? 0 : maxY.value, SPRING);
    if (open !== expanded) notify(open);
  };

  useImperativeHandle(ref, () => ({ expand: () => snapTo(true), collapse: () => snapTo(false) }));

  const onHeaderLayout = (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    if (Math.abs(h - headerH) < 1) return;
    setHeaderH(h);
    const collapsedY = Math.max(0, sheetH - h - insets.bottom);
    const wasCollapsed = y.value >= maxY.value - 1;
    maxY.value = collapsedY;
    if (wasCollapsed || !expanded) y.value = withSpring(collapsedY, SPRING);
  };

  const pan = usePanGesture({
    activeOffsetY: [-8, 8],
    failOffsetX: [-24, 24],
    onBegin: () => {
      'worklet';
      start.value = y.value;
    },
    onUpdate: (e) => {
      'worklet';
      const next = start.value + e.translationY;
      // Resistência ao passar dos limites.
      y.value = next < 0 ? next / 4 : next > maxY.value ? maxY.value + (next - maxY.value) / 4 : next;
    },
    onDeactivate: (e) => {
      'worklet';
      const open = e.velocityY < -500 ? true : e.velocityY > 500 ? false : y.value < maxY.value / 2;
      const wasOpen = start.value < maxY.value / 2;
      y.value = withSpring(open ? 0 : maxY.value, { ...SPRING, velocity: e.velocityY });
      if (open !== wasOpen) scheduleOnRN(notify, open);
    },
  });

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));

  return (
    <Animated.View
      style={[styles.sheet, { height: sheetH, backgroundColor: colors.surface, shadowColor: '#000' }, sheetStyle]}
      pointerEvents="box-none"
    >
      <GestureDetector gesture={pan}>
        <View onLayout={onHeaderLayout}>
          <Pressable
            onPress={() => snapTo(!expanded)}
            accessibilityRole="button"
            accessibilityLabel={expandLabel}
            accessibilityState={{ expanded }}
            hitSlop={8}
            style={styles.handleArea}
          >
            <View style={[styles.handle, { backgroundColor: colors.border }]} />
          </Pressable>
          {header}
        </View>
      </GestureDetector>
      <View style={{ flex: 1, paddingBottom: insets.bottom }}>{children}</View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: -4 },
    elevation: 16,
    overflow: 'hidden',
  },
  handleArea: { alignItems: 'center', paddingTop: 10, paddingBottom: 6 },
  handle: { width: 40, height: 5, borderRadius: 3 },
});
