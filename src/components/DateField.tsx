import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { IconButton } from '@/components/ui';
import { dateForDay, formatDate, todayIso } from '@/domain/dates';
import { useSettings } from '@/settings/SettingsProvider';
import { useTheme } from '@/theme';

/**
 * Campo de data opcional com calendário embutido (sem dependências nativas).
 * Destaca o intervalo da viagem a partir da data de início e do número de dias.
 */
export function DateField({
  value,
  onChange,
  rangeDays,
}: {
  value: string | null;
  onChange: (iso: string | null) => void;
  rangeDays: number;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { locale } = useSettings();
  const [open, setOpen] = useState(false);

  if (!value) {
    return (
      <Pressable
        onPress={() => {
          onChange(todayIso());
          setOpen(true);
        }}
        style={[styles.empty, { borderColor: colors.border, backgroundColor: colors.surface }]}
      >
        <Ionicons name="calendar-outline" size={18} color={colors.primary} />
        <Text style={{ color: colors.primary, fontWeight: '600', fontSize: 15 }}>{t('trips.setStartDate')}</Text>
      </Pressable>
    );
  }

  const end = dateForDay(value, rangeDays);
  return (
    <View style={[styles.box, { borderColor: colors.border, backgroundColor: colors.surface }]}>
      <Pressable onPress={() => setOpen((o) => !o)} style={styles.header}>
        <Ionicons name="calendar" size={18} color={colors.primary} />
        <Text style={[styles.value, { color: colors.text }]}>
          {formatDate(value, locale, { weekday: 'short', year: 'numeric' })}
          {rangeDays > 1 ? `  →  ${formatDate(end, locale, { weekday: 'short' })}` : ''}
        </Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textMuted} />
      </Pressable>
      {open && <Calendar value={value} end={end} onSelect={onChange} />}
      <Pressable onPress={() => onChange(null)} style={styles.remove}>
        <Text style={{ color: colors.danger, fontSize: 14 }}>{t('trips.removeStartDate')}</Text>
      </Pressable>
    </View>
  );
}

function Calendar({ value, end, onSelect }: { value: string; end: string; onSelect: (iso: string) => void }) {
  const { colors } = useTheme();
  const { locale } = useSettings();
  const [month, setMonth] = useState(() => value.slice(0, 7)); // YYYY-MM
  const mondayFirst = locale !== 'en';

  const { cells, title, weekdays } = useMemo(() => {
    const [y, m] = month.split('-').map(Number);
    const first = new Date(Date.UTC(y, m - 1, 1));
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const offset = (first.getUTCDay() + (mondayFirst ? 6 : 0)) % 7;
    const list: (string | null)[] = Array(offset).fill(null);
    for (let d = 1; d <= daysInMonth; d++) list.push(`${month}-${String(d).padStart(2, '0')}`);
    const fmtTitle = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(first);
    const fmtDay = new Intl.DateTimeFormat(locale, { weekday: 'narrow', timeZone: 'UTC' });
    // 2024-01-01 foi segunda-feira; 2023-12-31 domingo.
    const base = mondayFirst ? Date.UTC(2024, 0, 1) : Date.UTC(2023, 11, 31);
    const wd = Array.from({ length: 7 }, (_, i) => fmtDay.format(new Date(base + i * 86_400_000)));
    return { cells: list, title: fmtTitle.charAt(0).toLocaleUpperCase(locale) + fmtTitle.slice(1), weekdays: wd };
  }, [month, locale, mondayFirst]);

  const shift = (delta: number) => {
    const [y, m] = month.split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    setMonth(d.toISOString().slice(0, 7));
  };

  return (
    <View style={styles.calendar}>
      <View style={styles.calHeader}>
        <IconButton icon="chevron-back" color={colors.text} label="‹" onPress={() => shift(-1)} />
        <Text style={[styles.calTitle, { color: colors.text }]}>{title}</Text>
        <IconButton icon="chevron-forward" color={colors.text} label="›" onPress={() => shift(1)} />
      </View>
      <View style={styles.grid}>
        {weekdays.map((w, i) => (
          <Text key={`w${i}`} style={[styles.cell, styles.weekday, { color: colors.textMuted }]}>
            {w}
          </Text>
        ))}
        {cells.map((iso, i) => {
          if (!iso) return <View key={`e${i}`} style={styles.cell} />;
          const isStart = iso === value;
          const inRange = iso > value && iso <= end;
          return (
            <Pressable key={iso} onPress={() => onSelect(iso)} style={styles.cell}>
              <View
                style={[
                  styles.dayCircle,
                  isStart && { backgroundColor: colors.primary },
                  inRange && { backgroundColor: colors.primarySoft },
                ]}
              >
                <Text style={{ color: isStart ? colors.primaryText : colors.text, fontWeight: isStart ? '700' : '400' }}>
                  {Number(iso.slice(8))}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  box: { borderWidth: 1, borderRadius: 12, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 13 },
  value: { flex: 1, fontSize: 15, fontWeight: '600' },
  remove: { paddingHorizontal: 14, paddingBottom: 12 },
  calendar: { paddingHorizontal: 8, paddingBottom: 8 },
  calHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  calTitle: { fontSize: 15, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  weekday: { fontSize: 12, fontWeight: '600', textAlign: 'center', aspectRatio: undefined, paddingVertical: 4 },
  dayCircle: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});
