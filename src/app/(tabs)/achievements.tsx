import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PressableScale } from '@/components/PressableScale';
import { ProgressRing } from '@/components/ProgressRing';
import { EmptyState, shadow, type IconName } from '@/components/ui';
import { loadAllProgress } from '@/db/progress';
import { useRepos } from '@/db/useRepos';
import { computeAchievements, type Medal, type TripProgress } from '@/domain/achievements';
import { convertDistance, formatDistance } from '@/domain/units';
import { useFocusData } from '@/hooks/useFocusData';
import { useSettings } from '@/settings/SettingsProvider';
import { useTheme } from '@/theme';
import { haptics } from '@/utils/haptics';

/** Nível de explorador, estatísticas, medalhas e progresso por viagem. */
export default function AchievementsScreen() {
  const { t } = useTranslation();
  const { colors, fonts } = useTheme();
  const { settings, locale } = useSettings();
  const insets = useSafeAreaInsets();
  const repos = useRepos();
  const { data } = useFocusData(async () => {
    const progress = await loadAllProgress(repos);
    return { progress, achievements: computeAchievements({ ...progress, now: new Date() }) };
  });

  if (!data) return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  const { achievements: a, progress } = data;
  const dist = convertDistance(a.totalM, settings.units);
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const won = a.medals.filter((m) => m.earned).length;
  const explored = progress.trips.filter((tr) => tr.exploredM > 0).sort((x, y) => y.exploredM - x.exploredM);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: 40 }}>
      <Text style={[styles.title, { color: colors.text, fontFamily: fonts.display }]}>{t('achievements.title')}</Text>

      {/* Nível e estatísticas */}
      <Animated.View entering={FadeInDown.springify().damping(18)} style={[styles.hero, shadow, { backgroundColor: colors.hero }]}>
        <View style={styles.heroTop}>
          <ProgressRing
            progress={a.level.progress}
            size={92}
            stroke={9}
            color={colors.explore}
            trackColor={colors.heroTrack}
            labelColor={colors.heroText}
            label={String(a.level.level)}
            sublabel={t('achievements.level')}
            accessibilityLabel={t('achievements.levelLine', { level: a.level.level, name: t(`achievements.levels.${a.level.id}`) })}
          />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ color: colors.heroText, fontFamily: fonts.display, fontSize: 22 }} numberOfLines={1}>
              {t(`achievements.levels.${a.level.id}`)}
            </Text>
            <Text style={{ color: colors.heroMuted, fontSize: 13 }}>
              {a.level.nextLevel
                ? t('achievements.toNext', { distance: formatDistance(a.level.remainingM, settings.units, locale), next: a.level.nextLevel })
                : t('achievements.maxLevel')}
            </Text>
          </View>
        </View>
        <View style={[styles.statsGrid, { borderTopColor: colors.heroTrack }]}>
          <Stat value={`${number.format(dist.value)} ${dist.unit}`} label={t('achievements.explored')} />
          <Stat value={String(a.streets)} label={t('achievements.streets')} />
          <Stat value={String(a.poisVisited)} label={t('achievements.visited')} />
          <Stat value={t('achievements.streakValue', { count: a.streakDays })} label={t('achievements.streak')} icon="flame" />
        </View>
      </Animated.View>

      {/* Medalhas */}
      <View style={styles.sectionHeader}>
        <Text style={[styles.section, { color: colors.text }]}>{t('achievements.medals')}</Text>
        <Text style={{ color: colors.textMuted, fontWeight: '600' }}>{t('achievements.medalsCount', { won, total: a.medals.length })}</Text>
      </View>
      <View style={styles.medalGrid}>
        {a.medals.map((m, i) => (
          <Animated.View key={m.id} entering={ZoomIn.delay(60 + i * 40).springify().damping(14)} style={styles.medalCell}>
            <MedalTile medal={m} />
          </Animated.View>
        ))}
      </View>

      {/* Viagens exploradas */}
      <Text style={[styles.section, { color: colors.text, paddingHorizontal: 20, marginTop: 26 }]}>{t('achievements.trips')}</Text>
      {explored.length === 0 ? (
        <EmptyState icon="footsteps-outline" title={t('achievements.noTrips')} />
      ) : (
        <View style={{ paddingHorizontal: 20, gap: 10, marginTop: 10 }}>
          {explored.map((tr, i) => (
            <Animated.View key={tr.tripId} entering={FadeInDown.delay(120 + i * 60).springify().damping(18)}>
              <TripBar trip={tr} />
            </Animated.View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

function Stat({ value, label, icon }: { value: string; label: string; icon?: IconName }) {
  const { colors, fonts } = useTheme();
  return (
    <View style={styles.stat}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        {icon && <Ionicons name={icon} size={16} color="#FB923C" />}
        <Text style={{ color: colors.heroText, fontFamily: fonts.display, fontSize: 20 }} numberOfLines={1}>
          {value}
        </Text>
      </View>
      <Text style={{ color: colors.heroMuted, fontSize: 12 }} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function MedalTile({ medal }: { medal: Medal }) {
  const { t } = useTranslation();
  const { colors, dark } = useTheme();
  const locked = !medal.earned && medal.progress === 0;
  const tint = locked ? colors.textMuted : medal.color;
  return (
    <PressableScale
      onPress={() => haptics.select()}
      accessibilityRole="text"
      accessibilityLabel={`${t(`achievements.medal.${medal.id}`)}. ${t(`achievements.medalHint.${medal.id}`)}`}
      style={[styles.medal, { backgroundColor: colors.surface, opacity: locked ? 0.55 : 1 }]}
    >
      <View style={{ width: 60, height: 60, alignItems: 'center', justifyContent: 'center' }}>
        {!medal.earned && !locked && (
          <View style={StyleSheet.absoluteFill}>
            <ProgressRing progress={medal.progress} size={60} stroke={4} color={medal.color} trackColor={colors.surfaceAlt} />
          </View>
        )}
        <View
          style={[
            styles.medalIcon,
            { backgroundColor: medal.earned ? medal.color : dark ? medal.color + '22' : medal.color + '18' },
          ]}
        >
          <Ionicons name={(locked ? 'lock-closed' : medal.icon) as IconName} size={22} color={medal.earned ? '#fff' : tint} />
        </View>
      </View>
      <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13, textAlign: 'center' }} numberOfLines={2}>
        {t(`achievements.medal.${medal.id}`)}
      </Text>
      <Text style={{ color: colors.textMuted, fontSize: 11, textAlign: 'center' }} numberOfLines={2}>
        {medal.earned || medal.value === null || medal.target === null
          ? t(`achievements.medalHint.${medal.id}`)
          : t('achievements.progress', { value: medal.value, target: medal.target })}
      </Text>
    </PressableScale>
  );
}

function TripBar({ trip }: { trip: TripProgress }) {
  const { colors } = useTheme();
  const { settings, locale } = useSettings();
  const pct = trip.percent ?? 0;
  return (
    <PressableScale
      onPress={() => router.push({ pathname: '/trips/[tripId]', params: { tripId: String(trip.tripId) } })}
      accessibilityRole="button"
      style={[styles.tripBar, { backgroundColor: colors.surface }]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
        <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15, flex: 1 }} numberOfLines={1}>
          {trip.name}
        </Text>
        <Text style={{ color: colors.textMuted, fontSize: 13 }}>{formatDistance(trip.exploredM, settings.units, locale)}</Text>
        {trip.percent !== null && (
          <Text style={{ color: colors.primary, fontWeight: '800', fontSize: 14 }}>
            {new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(trip.percent)}%
          </Text>
        )}
      </View>
      <View style={[styles.track, { backgroundColor: colors.surfaceAlt }]}>
        <View style={[styles.fill, { width: `${Math.max(2, Math.min(100, pct))}%`, backgroundColor: colors.explore }]} />
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 30, letterSpacing: -0.6, paddingHorizontal: 20 },
  hero: { marginHorizontal: 20, marginTop: 16, borderRadius: 24, overflow: 'hidden' },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 18 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', borderTopWidth: 1, paddingVertical: 12, paddingHorizontal: 10 },
  stat: { width: '50%', paddingHorizontal: 8, paddingVertical: 6, gap: 1 },
  sectionHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 20, marginTop: 26 },
  section: { fontSize: 17, fontWeight: '700' },
  medalGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 14, marginTop: 10 },
  medalCell: { width: '33.33%', padding: 6 },
  medal: { borderRadius: 18, paddingVertical: 14, paddingHorizontal: 8, alignItems: 'center', gap: 6, minHeight: 150 },
  medalIcon: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  tripBar: { borderRadius: 16, padding: 14, gap: 10 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
});
