import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, FormField, SegmentedControl, Stepper, ToggleRow } from '@/components/ui';
import { useRepos } from '@/db/useRepos';
import { confirmDestructive } from '@/utils/confirm';
import { formatDistance, shortDistanceValue } from '@/domain/units';
import { LANGUAGE_NAMES, LANGUAGES } from '@/i18n/languages';
import { useSettings } from '@/settings/SettingsProvider';
import { useTheme } from '@/theme';

const RADIUS_STEPS_M = [20, 30, 50, 75, 100, 150, 200];

export default function SettingsScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { settings, locale, setLanguage, setUnits, setAutoVisitRadius, setAutoVisitEnabled } = useSettings();
  const repos = useRepos();

  const deleteAllTracks = async () => {
    const ok = await confirmDestructive({
      title: t('settings.deleteTracksTitle'),
      message: t('settings.deleteTracksBody'),
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
    });
    if (!ok) return;
    await repos.tracks.deleteAll();
    await repos.streets.clearExplored(null);
    Alert.alert(t('settings.deleteTracks'), t('settings.tracksDeleted'));
  };

  const radiusIndex = Math.max(0, RADIUS_STEPS_M.indexOf(settings.autoVisitRadiusM));
  const radius = shortDistanceValue(settings.autoVisitRadiusM, settings.units);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <FormField label={t('settings.language')}>
        <View style={[styles.group, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {LANGUAGES.map((code, i) => (
            <Pressable
              key={code}
              onPress={() => setLanguage(code)}
              accessibilityRole="radio"
              accessibilityState={{ checked: settings.language === code }}
              style={[styles.option, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}
            >
              <Text style={[styles.optionText, { color: colors.text }]}>{LANGUAGE_NAMES[code]}</Text>
              {settings.language === code && <Ionicons name="checkmark" size={20} color={colors.primary} />}
            </Pressable>
          ))}
        </View>
      </FormField>

      <FormField
        label={t('settings.units')}
        hint={t('settings.example', {
          short: formatDistance(350, settings.units, locale),
          long: formatDistance(4200, settings.units, locale),
        })}
      >
        <SegmentedControl
          value={settings.units}
          onChange={setUnits}
          options={[
            { value: 'metric', label: t('settings.metric') },
            { value: 'imperial', label: t('settings.imperial') },
          ]}
        />
      </FormField>

      <View style={{ flexDirection: 'row', marginBottom: 12 }}>
        <ToggleRow
          label={t('settings.autoVisitToggle')}
          icon={settings.autoVisitEnabled ? 'checkmark-circle' : 'ellipse-outline'}
          activeColor={colors.success}
          value={settings.autoVisitEnabled}
          onChange={setAutoVisitEnabled}
        />
      </View>
      <FormField label={t('settings.autoVisit')} hint={t('settings.autoVisitHint')}>
        <Stepper
          value={radiusIndex}
          min={0}
          max={RADIUS_STEPS_M.length - 1}
          onChange={(i) => setAutoVisitRadius(RADIUS_STEPS_M[i])}
          format={() => `${new Intl.NumberFormat(locale).format(radius.value)} ${radius.unit}`}
        />
      </FormField>

      <Button label={t('settings.deleteTracks')} variant="danger" icon="trash-outline" onPress={deleteAllTracks} style={{ marginBottom: 16 }} />

      <View style={styles.about}>
        <Ionicons name="phone-portrait-outline" size={16} color={colors.textMuted} />
        <Text style={{ color: colors.textMuted, flex: 1 }}>{t('settings.about')}</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20 },
  group: { borderWidth: 1, borderRadius: 12, overflow: 'hidden' },
  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14 },
  optionText: { fontSize: 16 },
  about: { flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 8 },
});
