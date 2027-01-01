import Svg, { Circle, Path, Rect } from 'react-native-svg';

/** Logotipo do Wayfinder (grelha de ruas com o caminho explorado e bússola). */
export function Logo({ size = 34 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 220 220" accessibilityLabel="Wayfinder">
      <Rect width={220} height={220} rx={56} fill="#0F172A" />
      <Path d="M30 150 H70 V110 H110 V70 H150" stroke="#22C55E" strokeWidth={20} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <Circle cx={150} cy={70} r={36} fill="#0E7C86" />
      <Path d="M150 44 L162 70 L150 96 L138 70 Z" fill="#FFFFFF" />
      <Path d="M150 44 L162 70 L138 70 Z" fill="#F59E0B" />
    </Svg>
  );
}
