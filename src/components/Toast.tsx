import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';

import { shadow, type IconName } from '@/components/ui';
import { useTheme } from '@/theme';

export interface ToastData {
  icon?: IconName;
  iconColor?: string;
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}

/** Aviso temporário (com ação opcional, por exemplo «Anular»). */
export function useToast(durationMs = 4000) {
  const [toast, setToast] = useState<(ToastData & { key: number }) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback(
    (data: ToastData) => {
      if (timer.current) clearTimeout(timer.current);
      setToast({ ...data, key: Date.now() });
      timer.current = setTimeout(() => setToast(null), durationMs);
    },
    [durationMs],
  );
  const hide = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    setToast(null);
  }, []);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  return { toast, show, hide };
}

export function Toast({ toast, onHide, bottom }: { toast: (ToastData & { key: number }) | null; onHide: () => void; bottom: number }) {
  const { colors } = useTheme();
  if (!toast) return null;
  return (
    <Animated.View
      key={toast.key}
      entering={FadeInDown.springify().damping(18)}
      exiting={FadeOutDown.duration(180)}
      style={[styles.toast, shadow, { bottom, backgroundColor: colors.hero }]}
      accessibilityLiveRegion="polite"
    >
      {toast.icon && (
        <View style={[styles.icon, { backgroundColor: (toast.iconColor ?? colors.explore) + '33' }]}>
          <Ionicons name={toast.icon} size={18} color={toast.iconColor ?? colors.explore} />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.heroText, fontWeight: '700', fontSize: 14 }} numberOfLines={1}>
          {toast.title}
        </Text>
        {toast.subtitle ? (
          <Text style={{ color: colors.heroMuted, fontSize: 12 }} numberOfLines={1}>
            {toast.subtitle}
          </Text>
        ) : null}
      </View>
      {toast.actionLabel && toast.onAction && (
        <Pressable
          onPress={() => {
            toast.onAction?.();
            onHide();
          }}
          accessibilityRole="button"
          hitSlop={8}
          style={styles.action}
        >
          <Text style={{ color: colors.explore, fontWeight: '800', fontSize: 14 }}>{toast.actionLabel}</Text>
        </Pressable>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    left: 14,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingLeft: 12,
    paddingRight: 8,
    borderRadius: 16,
  },
  icon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  action: { paddingHorizontal: 10, paddingVertical: 6 },
});
