import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { FormScreen } from '@/components/forms/FormScreen';
import { Button, FormField, Input, Stepper } from '@/components/ui';
import type { LodgingInput, Trip } from '@/domain/types';
import { hasErrors, validateLodging, type ValidationErrors } from '@/domain/validation';

export function LodgingForm({
  trip,
  initial,
  suggestedFromDay = 1,
  onSubmit,
  onDelete,
}: {
  trip: Trip;
  initial?: LodgingInput;
  /** Primeiro dia ainda sem alojamento, para pré-preencher. */
  suggestedFromDay?: number;
  onSubmit: (input: LodgingInput) => Promise<void>;
  onDelete?: () => void;
}) {
  const { t } = useTranslation();
  const [form, setForm] = useState<LodgingInput>(
    initial ?? { name: '', address: null, coordinates: null, fromDay: suggestedFromDay, toDay: trip.days },
  );
  const [errors, setErrors] = useState<ValidationErrors<LodgingInput>>({});
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof LodgingInput>(key: K, value: LodgingInput[K]) => setForm((f) => ({ ...f, [key]: value }));
  const err = (key: keyof LodgingInput) => (errors[key] ? t(`errors.${errors[key]}`, { max: trip.days }) : undefined);

  const submit = async () => {
    const e = validateLodging(form, trip.days);
    setErrors(e);
    if (hasErrors(e)) return;
    setSaving(true);
    try {
      await onSubmit(form);
    } finally {
      setSaving(false);
    }
  };

  const dayLabel = (n: number) => t('common.day', { n });

  return (
    <FormScreen
      footer={
        <>
          {onDelete && <Button label={t('common.delete')} variant="danger" icon="trash-outline" onPress={onDelete} style={{ flex: 1 }} />}
          <Button label={t('common.save')} icon="checkmark" onPress={submit} disabled={saving} style={{ flex: 2 }} />
        </>
      }
    >
      <FormField label={t('lodgings.name')} error={err('name')}>
        <Input
          value={form.name}
          onChangeText={(v) => set('name', v)}
          placeholder={t('lodgings.namePlaceholder')}
          invalid={!!errors.name}
          autoFocus={!initial}
        />
      </FormField>
      <FormField label={t('lodgings.address')} optionalLabel={t('common.optional')} hint={t('pois.addressHint')}>
        <Input value={form.address ?? ''} onChangeText={(v) => set('address', v)} placeholder={t('lodgings.addressPlaceholder')} />
      </FormField>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <FormField label={t('lodgings.fromDay')} error={err('fromDay')}>
            <Stepper
              value={form.fromDay}
              min={1}
              max={trip.days}
              format={dayLabel}
              onChange={(v) => setForm((f) => ({ ...f, fromDay: v, toDay: Math.max(v, f.toDay) }))}
            />
          </FormField>
        </View>
        <View style={{ flex: 1 }}>
          <FormField label={t('lodgings.toDay')} error={err('toDay')}>
            <Stepper value={form.toDay} min={form.fromDay} max={trip.days} format={dayLabel} onChange={(v) => set('toDay', v)} />
          </FormField>
        </View>
      </View>
    </FormScreen>
  );
}
