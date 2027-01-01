import { useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { useTheme } from '@/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Anel de progresso (que se enche com animação) com um texto ao centro (percentagem, "2/5", nível…). */
export function ProgressRing({
  progress,
  size = 56,
  stroke = 6,
  color,
  trackColor,
  label,
  sublabel,
  labelColor,
  accessibilityLabel,
}: {
  /** 0..1 */
  progress: number;
  size?: number;
  stroke?: number;
  color: string;
  trackColor: string;
  label?: string;
  sublabel?: string;
  labelColor?: string;
  accessibilityLabel?: string;
}) {
  const { colors, fonts } = useTheme();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, progress));
  const animated = useSharedValue(0);
  useEffect(() => {
    animated.value = withTiming(p, { duration: 900, easing: Easing.out(Easing.cubic) });
  }, [p, animated]);
  const arcProps = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - animated.value) }));
  return (
    <View
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
      accessible={!!(accessibilityLabel ?? label)}
      accessibilityLabel={accessibilityLabel ?? label}
    >
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={trackColor} strokeWidth={stroke} fill="none" />
        {p > 0 && (
          <AnimatedCircle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={color}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${c} ${c}`}
            animatedProps={arcProps}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </Svg>
      {label ? (
        <Text style={{ color: labelColor ?? colors.text, fontFamily: fonts.display, fontSize: size * 0.24 }}>{label}</Text>
      ) : null}
      {sublabel ? (
        <Text style={{ color: labelColor ?? colors.textMuted, fontSize: Math.max(9, size * 0.11), fontWeight: '600', opacity: 0.8 }}>
          {sublabel}
        </Text>
      ) : null}
    </View>
  );
}
