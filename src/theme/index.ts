import { useColorScheme } from 'react-native';

const palette = {
  light: {
    background: '#F4F6FA',
    surface: '#FFFFFF',
    surfaceAlt: '#EEF1F6',
    text: '#0F172A',
    textMuted: '#64748B',
    border: '#E2E8F0',
    primary: '#0E7C86',
    primaryText: '#FFFFFF',
    primarySoft: '#D7F0F1',
    danger: '#DC2626',
    warning: '#B45309',
    warningSoft: '#FEF3C7',
    success: '#16A34A',
  },
  dark: {
    background: '#0B1120',
    surface: '#151D2E',
    surfaceAlt: '#1E293B',
    text: '#F1F5F9',
    textMuted: '#94A3B8',
    border: '#263247',
    primary: '#2BB3BD',
    primaryText: '#04252A',
    primarySoft: '#123A40',
    danger: '#F87171',
    warning: '#FBBF24',
    warningSoft: '#3A2E0E',
    success: '#4ADE80',
  },
};

export type Colors = typeof palette.light;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 18, pill: 999 } as const;

export function useTheme() {
  const scheme = useColorScheme();
  const colors = scheme === 'dark' ? palette.dark : palette.light;
  return { colors, dark: scheme === 'dark', spacing, radius };
}
