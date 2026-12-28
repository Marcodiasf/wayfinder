import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { DayPicker } from '@/components/DayPicker';
import { FormScreen } from '@/components/forms/FormScreen';
import { PlaceSearch } from '@/components/PlaceSearch';
import { Button, Chip, FormField, Input, ToggleRow, type IconName } from '@/components/ui';
import { CATEGORIES, CATEGORY_IDS, FAVORITE_COLOR } from '@/domain/categories';
import type { Coordinates, PoiInput, Trip } from '@/domain/types';
import { hasErrors, validatePoi, type ValidationErrors } from '@/domain/validation';
import { useTheme } from '@/theme';

const EMPTY: PoiInput = {
  name: '',
  address: null,
  coordinates: null,
  category: 'monument',
  favorite: false,
  visited: false,
  pinnedDay: null,
  notes: null,
};

export function PoiForm({
  trip,
  initial,
  near,
  onSubmit,
  onDelete,
}: {
  trip: Trip;
  initial?: PoiInput;
  /** Centro da viagem, para dar prioridade a resultados próximos na pesquisa. */
  near?: Coordinates | null;
  onSubmit: (input: PoiInput) => Promise<void>;
  onDelete?: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [form, setForm] = useState<PoiInput>(initial ?? EMPTY);
  const [errors, setErrors] = useState<ValidationErrors<PoiInput>>({});
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof PoiInput>(key: K, value: PoiInput[K]) => setForm((f) => ({ ...f, [key]: value }));

  const submit = async () => {
    const e = validatePoi(form, trip.days);
    setErrors(e);
    if (hasErrors(e)) return;
    setSaving(true);
    try {
      await onSubmit(form);
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormScreen
      footer={
        <>
          {onDelete && <Button label={t('common.delete')} variant="danger" icon="trash-outline" onPress={onDelete} style={{ flex: 1 }} />}
          <Button label={t('common.save')} icon="checkmark" onPress={submit} disabled={saving} style={{ flex: 2 }} />
        </>
      }
    >
      <FormField label={t('places.search')} optionalLabel={t('common.optional')}>
        <PlaceSearch
          coordinates={form.coordinates}
          near={near}
          onClear={() => set('coordinates', null)}
          onPick={(place) =>
            setForm((f) => ({
              ...f,
              name: f.name.trim() ? f.name : place.name,
              address: place.address || f.address,
              coordinates: place.coordinates,
              // Num ponto novo, aproveita a categoria sugerida pelo OpenStreetMap.
              category: !initial && place.suggestedCategory ? place.suggestedCategory : f.category,
            }))
          }
        />
      </FormField>

      <FormField label={t('pois.name')} error={errors.name && t(`errors.${errors.name}`)}>
        <Input
          value={form.name}
          onChangeText={(v) => set('name', v)}
          placeholder={t('pois.namePlaceholder')}
          invalid={!!errors.name}
        />
      </FormField>

      <FormField label={t('pois.category')}>
        <View style={styles.wrap}>
          {CATEGORY_IDS.map((id) => (
            <Chip
              key={id}
              label={t(`categories.${id}`)}
              icon={CATEGORIES[id].icon as IconName}
              color={CATEGORIES[id].color}
              selected={form.category === id}
              onPress={() => set('category', id)}
            />
          ))}
        </View>
      </FormField>

      <View style={styles.toggles}>
        <ToggleRow
          label={t('pois.favorite')}
          icon={form.favorite ? 'star' : 'star-outline'}
          activeColor={FAVORITE_COLOR}
          value={form.favorite}
          onChange={(v) => set('favorite', v)}
        />
        <ToggleRow
          label={t('pois.visited')}
          icon={form.visited ? 'checkmark-circle' : 'ellipse-outline'}
          activeColor={colors.success}
          value={form.visited}
          onChange={(v) => set('visited', v)}
        />
      </View>

      <FormField label={t('pois.address')} optionalLabel={t('common.optional')} hint={t('pois.addressHint')}>
        <Input value={form.address ?? ''} onChangeText={(v) => set('address', v)} placeholder={t('pois.addressPlaceholder')} />
      </FormField>

      <FormField
        label={t('pois.pinnedDay')}
        optionalLabel={t('common.optional')}
        error={errors.pinnedDay && t(`errors.${errors.pinnedDay}`, { max: trip.days })}
      >
        <DayPicker
          days={trip.days}
          startDate={trip.startDate}
          value={form.pinnedDay}
          onChange={(d) => set('pinnedDay', d)}
          anyLabel={t('pois.anyDay')}
        />
      </FormField>

      <FormField label={t('pois.notes')} optionalLabel={t('common.optional')}>
        <Input value={form.notes ?? ''} onChangeText={(v) => set('notes', v)} placeholder={t('pois.notesPlaceholder')} multiline />
      </FormField>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  toggles: { flexDirection: 'row', gap: 12, marginBottom: 18 },
});
