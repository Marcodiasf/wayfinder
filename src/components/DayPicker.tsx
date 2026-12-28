import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet } from 'react-native';

import { Chip } from '@/components/ui';
import { dateForDay, formatDate } from '@/domain/dates';
import { useSettings } from '@/settings/SettingsProvider';

/** Escolha de um dia da viagem (ou "qualquer dia", se `anyLabel` for dado). */
export function DayPicker({
  days,
  value,
  onChange,
  startDate,
  anyLabel,
}: {
  days: number;
  value: number | null;
  onChange: (day: number | null) => void;
  startDate?: string | null;
  anyLabel?: string;
}) {
  const { t } = useTranslation();
  const { locale } = useSettings();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {anyLabel && <Chip label={anyLabel} selected={value === null} onPress={() => onChange(null)} />}
      {Array.from({ length: days }, (_, i) => i + 1).map((d) => (
        <Chip
          key={d}
          label={
            startDate
              ? `${t('common.day', { n: d })} · ${formatDate(dateForDay(startDate, d), locale)}`
              : t('common.day', { n: d })
          }
          selected={value === d}
          onPress={() => onChange(d)}
        />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({ row: { gap: 8, paddingVertical: 2 } });
