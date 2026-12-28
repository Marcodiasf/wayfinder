import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { CategoryIcon } from '@/components/CategoryIcon';
import { Input } from '@/components/ui';
import type { Coordinates } from '@/domain/types';
import { GeocodingHttpError, searchPlaces, type PlaceResult } from '@/services/geocoding';
import { useSettings } from '@/settings/SettingsProvider';
import { useTheme } from '@/theme';

const MIN_CHARS = 3;

/**
 * Pesquisa de locais por nome. Ao escolher um resultado, devolve nome, morada, coordenadas
 * e uma categoria sugerida; o formulário decide o que aproveitar.
 * A pesquisa só corre quando o utilizador a pede (botão ou tecla de pesquisa do teclado):
 * as regras do Nominatim proíbem pesquisar automaticamente enquanto se escreve.
 */
export function PlaceSearch({
  coordinates,
  near,
  onPick,
  onClear,
}: {
  coordinates: Coordinates | null;
  near?: Coordinates | null;
  onPick: (place: PlaceResult) => void;
  onClear: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { locale } = useSettings();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlaceResult[]>([]);
  const [status, setStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [httpStatus, setHttpStatus] = useState<number | null>(null);
  const [searching, setSearching] = useState(!coordinates);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const canSearch = query.trim().length >= MIN_CHARS && status !== 'loading';

  const runSearch = async () => {
    if (!canSearch) return;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setStatus('loading');
    try {
      setResults(await searchPlaces(query, { near, language: locale, signal: controller.signal }));
      setStatus('done');
    } catch (e) {
      if (controller.signal.aborted) return;
      // Aparece no terminal do `npx expo start`, para diagnóstico.
      console.warn('[pesquisa de locais]', e instanceof Error ? `${e.name}: ${e.message}` : String(e));
      setHttpStatus(e instanceof GeocodingHttpError ? e.status : null);
      setStatus('error');
    }
  };

  if (coordinates && !searching) {
    return (
      <View style={[styles.located, { backgroundColor: colors.primarySoft }]}>
        <Ionicons name="location" size={20} color={colors.primary} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text, fontWeight: '600' }}>{t('places.located')}</Text>
          <Text style={{ color: colors.textMuted, fontSize: 12 }}>
            {coordinates.latitude.toFixed(5)}, {coordinates.longitude.toFixed(5)}
          </Text>
        </View>
        <Pressable onPress={() => setSearching(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('places.search')}>
          <Ionicons name="search" size={20} color={colors.primary} />
        </Pressable>
        <Pressable onPress={onClear} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('places.removeLocation')}>
          <Ionicons name="close-circle" size={22} color={colors.textMuted} />
        </Pressable>
      </View>
    );
  }

  return (
    <View>
      <View style={styles.searchRow}>
        <Input
          value={query}
          onChangeText={(v) => {
            setQuery(v);
            if (status !== 'loading') setStatus('idle');
          }}
          placeholder={t('places.searchPlaceholder')}
          autoCorrect={false}
          returnKeyType="search"
          onSubmitEditing={runSearch}
          style={{ flex: 1 }}
        />
        <Pressable
          onPress={runSearch}
          disabled={!canSearch}
          accessibilityRole="button"
          accessibilityLabel={t('places.search')}
          style={({ pressed }) => [
            styles.searchButton,
            { backgroundColor: colors.primary, opacity: !canSearch ? 0.4 : pressed ? 0.8 : 1 },
          ]}
        >
          {status === 'loading' ? (
            <ActivityIndicator color={colors.primaryText} />
          ) : (
            <Ionicons name="search" size={20} color={colors.primaryText} />
          )}
        </Pressable>
      </View>
      {status === 'error' && (
        <Text style={[styles.note, { color: colors.danger }]}>
          {httpStatus ? t('places.serviceError', { status: httpStatus }) : t('places.error')}
        </Text>
      )}
      {status === 'done' && results.length === 0 && (
        <Text style={[styles.note, { color: colors.textMuted }]}>{t('places.noResults')}</Text>
      )}
      {results.length > 0 && (
        <View style={[styles.results, { borderColor: colors.border, backgroundColor: colors.surface }]}>
          {results.map((r, i) => (
            <Pressable
              key={r.id}
              onPress={() => {
                onPick(r);
                setQuery('');
                setResults([]);
                setSearching(false);
              }}
              style={({ pressed }) => [
                styles.result,
                i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                pressed && { backgroundColor: colors.surfaceAlt },
              ]}
            >
              {r.suggestedCategory ? (
                <CategoryIcon category={r.suggestedCategory} size={28} />
              ) : (
                <Ionicons name="location-outline" size={22} color={colors.textMuted} style={{ width: 28, textAlign: 'center' }} />
              )}
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: '600' }} numberOfLines={1}>
                  {r.name}
                </Text>
                {r.address ? (
                  <Text style={{ color: colors.textMuted, fontSize: 13 }} numberOfLines={1}>
                    {r.address}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          ))}
        </View>
      )}
      <Text style={[styles.note, { color: colors.textMuted }]}>
        {status === 'idle' ? t('places.searchHint') : t('places.credit')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  located: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 12 },
  searchRow: { flexDirection: 'row', gap: 8 },
  searchButton: { width: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  results: { borderWidth: 1, borderRadius: 12, marginTop: 8, overflow: 'hidden' },
  result: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10 },
  note: { fontSize: 12, marginTop: 6 },
});
