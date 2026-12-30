import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CategoryIcon } from '@/components/CategoryIcon';
import { Banner, Chip, EmptyState, shadow, type IconName } from '@/components/ui';
import { useRepos } from '@/db/useRepos';
import { CATEGORIES } from '@/domain/categories';
import { planItinerary, type TransportMode } from '@/domain/itinerary';
import type { Poi } from '@/domain/types';
import { useFocusData } from '@/hooks/useFocusData';
import {
  agentConfig,
  AgentHttpError,
  buildAgentRequest,
  callAgent,
  parseAgentResponse,
  summarizeForHistory,
  type AgentAction,
  type AgentDayChange,
  type AgentMode,
  type AgentResponse,
  type AgentSuggestion,
  type AgentTransportTip,
  type AgentTurn,
} from '@/services/agent';
import { searchPlaces } from '@/services/geocoding';
import { useSettings } from '@/settings/SettingsProvider';
import { useTheme } from '@/theme';
import { dayColor } from '@/theme/dayColors';

type Entry =
  | { id: number; role: 'user'; text: string }
  | { id: number; role: 'assistant'; response: AgentResponse }
  | { id: number; role: 'error'; text: string };

type NewEntry = Entry extends infer E ? (E extends Entry ? Omit<E, 'id'> : never) : never;

const MODE_ICONS: Record<AgentMode, IconName> = {
  walking: 'walk',
  cycling: 'bicycle',
  transit: 'subway',
  taxi: 'car-sport',
  car: 'car',
};

/** Ecrã do agente IA: atalhos para os pedidos mais comuns e conversa livre. */
export default function AgentScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { settings } = useSettings();
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  const id = Number(tripId);
  const repos = useRepos();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const nextId = useRef(1);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [history, setHistory] = useState<AgentTurn[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [modes, setModes] = useState<Record<number, TransportMode>>({});

  const { data, reload } = useFocusData(async () => ({
    trip: await repos.trips.get(id),
    pois: await repos.pois.listByTrip(id),
    lodgings: await repos.lodgings.listByTrip(id),
  }));

  useEffect(() => {
    void repos.itinerary.getModes(id).then(setModes);
  }, [repos, id]);

  const plan = useMemo(
    () => (data?.trip ? planItinerary({ days: data.trip.days, pois: data.pois, lodgings: data.lodgings }) : undefined),
    [data],
  );

  if (!data) return null;
  const { trip, pois, lodgings } = data;
  if (!trip || !plan) return <EmptyState icon="alert-circle-outline" title={t('errors.notFound')} />;
  const configured = agentConfig() !== null;

  const push = (e: NewEntry) => {
    setEntries((prev) => [...prev, { ...e, id: nextId.current++ } as Entry]);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
  };

  const ask = async (action: AgentAction, message?: string) => {
    if (loading) return;
    const userText = action === 'chat' ? (message ?? '').trim() : t(`agent.actions.${action}`);
    if (!userText) return;
    push({ role: 'user', text: userText });
    setInput('');
    setLoading(true);
    try {
      const request = buildAgentRequest({ trip, pois, lodgings, plan, modes, settings, action, message, history });
      const raw = await callAgent(request);
      const response = parseAgentResponse(raw, {
        days: trip.days,
        poiIds: new Set(pois.map((p) => p.id)),
        existingNames: pois.map((p) => p.name),
      });
      push({ role: 'assistant', response });
      setHistory((h) => [...h, { role: 'user' as const, text: userText }, { role: 'assistant' as const, text: summarizeForHistory(response) }].slice(-6));
    } catch (e) {
      console.warn('[agente]', e instanceof Error ? e.message : String(e));
      push({
        role: 'error',
        text: e instanceof AgentHttpError ? t('agent.serverError', { message: `${e.status} ${e.message}` }) : t('agent.error'),
      });
    } finally {
      setLoading(false);
    }
  };

  const addSuggestion = async (s: AgentSuggestion): Promise<'located' | 'unlocated'> => {
    // Procura o local para lhe dar coordenadas; se não o encontrar, adiciona-o na mesma.
    let place = null;
    try {
      const results = await searchPlaces(`${s.name}, ${trip.destination}`, { language: settings.language, limit: 1 });
      place = results[0] ?? null;
    } catch {
      place = null;
    }
    await repos.pois.create(trip.id, {
      name: s.name,
      address: place?.address ?? null,
      coordinates: place?.coordinates ?? null,
      category: s.category,
      favorite: false,
      visited: false,
      pinnedDay: null,
      notes: s.reason || null,
    });
    await reload();
    return place ? 'located' : 'unlocated';
  };

  const applyDayChange = async (c: AgentDayChange) => {
    const p = pois.find((x) => x.id === c.poiId);
    if (!p) return;
    await repos.pois.update(p.id, { ...p, pinnedDay: c.day });
    await reload();
  };

  const useMode = async (tip: AgentTransportTip) => {
    if (tip.mode === 'transit') return;
    await repos.itinerary.setMode(trip.id, tip.day, tip.mode);
    setModes(await repos.itinerary.getModes(trip.id));
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 64 : 0}
    >
      <Stack.Screen options={{ title: t('agent.title') }} />
      <ScrollView ref={scrollRef} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {!configured && <Banner icon="construct-outline" text={t('agent.notConfigured')} />}
        <Bubble role="assistant">
          <Text style={{ color: colors.text, lineHeight: 21 }}>{t('agent.intro')}</Text>
        </Bubble>

        {entries.map((e) =>
          e.role === 'user' ? (
            <Bubble key={e.id} role="user">
              <Text style={{ color: colors.primaryText }}>{e.text}</Text>
            </Bubble>
          ) : e.role === 'error' ? (
            <Banner key={e.id} icon="alert-circle-outline" text={e.text} />
          ) : (
            <AssistantAnswer
              key={e.id}
              response={e.response}
              pois={pois}
              onAdd={addSuggestion}
              onApplyDayChange={applyDayChange}
              onUseMode={useMode}
            />
          ),
        )}

        {loading && (
          <View style={styles.thinking}>
            <ActivityIndicator color={colors.primary} />
            <Text style={{ color: colors.textMuted }}>{t('agent.thinking')}</Text>
          </View>
        )}
        <Text style={[styles.disclaimer, { color: colors.textMuted }]}>{t('agent.disclaimer')}</Text>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 8, borderTopColor: colors.border, backgroundColor: colors.background }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quick} keyboardShouldPersistTaps="handled">
          <Chip label={t('agent.actions.suggest')} icon="sparkles" selected={false} onPress={() => ask('suggest')} />
          <Chip label={t('agent.actions.reorganize')} icon="calendar" selected={false} onPress={() => ask('reorganize')} />
          <Chip label={t('agent.actions.transport')} icon="subway" selected={false} onPress={() => ask('transport')} />
        </ScrollView>
        <View style={styles.inputRow}>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder={t('agent.placeholder')}
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
            multiline
            maxLength={1000}
          />
          <Pressable
            onPress={() => ask('chat', input)}
            disabled={loading || !input.trim()}
            accessibilityRole="button"
            accessibilityLabel={t('agent.send')}
            style={({ pressed }) => [
              styles.send,
              { backgroundColor: colors.primary, opacity: loading || !input.trim() ? 0.4 : pressed ? 0.8 : 1 },
            ]}
          >
            <Ionicons name="arrow-up" size={22} color={colors.primaryText} />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

function Bubble({ role, children }: { role: 'user' | 'assistant'; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.bubble,
        role === 'user'
          ? { alignSelf: 'flex-end', backgroundColor: colors.primary, borderBottomRightRadius: 4 }
          : { alignSelf: 'flex-start', backgroundColor: colors.surface, borderBottomLeftRadius: 4, ...shadow },
      ]}
    >
      {children}
    </View>
  );
}

function AssistantAnswer({
  response,
  pois,
  onAdd,
  onApplyDayChange,
  onUseMode,
}: {
  response: AgentResponse;
  pois: Poi[];
  onAdd: (s: AgentSuggestion) => Promise<'located' | 'unlocated'>;
  onApplyDayChange: (c: AgentDayChange) => Promise<void>;
  onUseMode: (t: AgentTransportTip) => Promise<void>;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const nothing = !response.message && !response.suggestions.length && !response.dayChanges.length && !response.transport.length;

  return (
    <View style={{ gap: 8 }}>
      {(response.message || nothing) && (
        <Bubble role="assistant">
          <Text style={{ color: colors.text, lineHeight: 21 }}>{response.message || t('agent.empty')}</Text>
        </Bubble>
      )}
      {response.suggestions.map((s, i) => (
        <SuggestionCard key={`s${i}`} suggestion={s} onAdd={onAdd} />
      ))}
      {response.dayChanges.map((c, i) => {
        const p = pois.find((x) => x.id === c.poiId);
        if (!p) return null;
        return <DayChangeCard key={`d${i}`} change={c} poi={p} onApply={onApplyDayChange} />;
      })}
      {response.transport.map((tip, i) => (
        <TransportCard key={`t${i}`} tip={tip} onUse={onUseMode} />
      ))}
    </View>
  );
}

function ActionButton({
  label,
  doneLabel,
  onPress,
}: {
  label: string;
  doneLabel: string;
  onPress: () => Promise<string | void>;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [doneText, setDoneText] = useState(doneLabel);
  return (
    <Pressable
      disabled={state !== 'idle'}
      onPress={async () => {
        setState('busy');
        try {
          const result = await onPress();
          if (typeof result === 'string') setDoneText(result);
          setState('done');
        } catch {
          setState('idle');
        }
      }}
      style={[styles.action, { backgroundColor: state === 'done' ? colors.surfaceAlt : colors.primary }]}
    >
      {state === 'busy' ? (
        <ActivityIndicator size="small" color={colors.primaryText} />
      ) : state === 'done' ? (
        <>
          <Ionicons name="checkmark" size={16} color={colors.success} />
          <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>{doneText}</Text>
        </>
      ) : (
        <Text style={{ color: colors.primaryText, fontWeight: '700', fontSize: 13 }}>{label || t('agent.add')}</Text>
      )}
    </Pressable>
  );
}

function SuggestionCard({ suggestion, onAdd }: { suggestion: AgentSuggestion; onAdd: (s: AgentSuggestion) => Promise<'located' | 'unlocated'> }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={[styles.card, shadow, { backgroundColor: colors.surface }]}>
      <CategoryIcon category={suggestion.category} size={36} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: colors.text, fontWeight: '700' }}>{suggestion.name}</Text>
        <Text style={{ color: CATEGORIES[suggestion.category].color, fontSize: 12, fontWeight: '600' }}>
          {t(`categories.${suggestion.category}`)}
        </Text>
        {suggestion.reason ? <Text style={{ color: colors.textMuted, fontSize: 13 }}>{suggestion.reason}</Text> : null}
      </View>
      <ActionButton
        label={t('agent.add')}
        doneLabel={t('agent.added')}
        onPress={async () => ((await onAdd(suggestion)) === 'located' ? t('agent.added') : t('agent.addedNoLocation'))}
      />
    </View>
  );
}

function DayChangeCard({ change, poi, onApply }: { change: AgentDayChange; poi: Poi; onApply: (c: AgentDayChange) => Promise<void> }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={[styles.card, shadow, { backgroundColor: colors.surface }]}>
      <CategoryIcon category={poi.category} size={36} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: colors.text, fontWeight: '700' }}>
          {change.day === null ? t('agent.unpin', { name: poi.name }) : t('agent.moveTo', { name: poi.name, day: change.day })}
        </Text>
        {change.reason ? <Text style={{ color: colors.textMuted, fontSize: 13 }}>{change.reason}</Text> : null}
      </View>
      <ActionButton label={t('agent.apply')} doneLabel={t('agent.applied')} onPress={() => onApply(change)} />
    </View>
  );
}

function TransportCard({ tip, onUse }: { tip: AgentTransportTip; onUse: (t: AgentTransportTip) => Promise<void> }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={[styles.card, shadow, { backgroundColor: colors.surface, borderLeftWidth: 4, borderLeftColor: dayColor(tip.day) }]}>
      <Ionicons name={MODE_ICONS[tip.mode]} size={26} color={dayColor(tip.day)} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: colors.text, fontWeight: '700' }}>
          {t('agent.dayTip', { n: tip.day })} · {tip.mode === 'transit' ? t('agent.transit') : t(`itinerary.modes.${tip.mode}`)}
        </Text>
        <Text style={{ color: colors.textMuted, fontSize: 13 }}>{tip.advice}</Text>
      </View>
      {tip.mode !== 'transit' && <ActionButton label={t('agent.useMode')} doneLabel={t('agent.applied')} onPress={() => onUse(tip)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 10, paddingBottom: 24 },
  bubble: { maxWidth: '88%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16 },
  thinking: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  disclaimer: { fontSize: 11, textAlign: 'center', marginTop: 8 },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8, gap: 8 },
  quick: { gap: 8, paddingHorizontal: 12 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 12 },
  input: { flex: 1, borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, fontSize: 16, maxHeight: 120 },
  send: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14 },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    minWidth: 78,
    justifyContent: 'center',
  },
});
