import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { DateField } from '@/components/DateField';
import { FormScreen } from '@/components/forms/FormScreen';
import { Banner, Button, FormField, Input, Stepper } from '@/components/ui';
import type { TripInput } from '@/domain/types';
import { hasErrors, MAX_TRIP_DAYS, validateTrip, type ValidationErrors } from '@/domain/validation';

const EMPTY: TripInput = { name: '', origin: '', destination: '', days: 3, startDate: null };

export function TripForm({
  initial,
  onSubmit,
  onDelete,
}: {
  initial?: TripInput;
  onSubmit: (input: TripInput) => Promise<void>;
  onDelete?: () => void;
}) {
  const { t } = useTranslation();
  const [form, setForm] = useState<TripInput>(initial ?? EMPTY);
  const [errors, setErrors] = useState<ValidationErrors<TripInput>>({});
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof TripInput>(key: K, value: TripInput[K]) => setForm((f) => ({ ...f, [key]: value }));
  const err = (key: keyof TripInput) => (errors[key] ? t(`errors.${errors[key]}`, { max: MAX_TRIP_DAYS }) : undefined);

  const submit = async () => {
    const e = validateTrip(form);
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
      <FormField label={t('trips.name')} error={err('name')}>
        <Input
          value={form.name}
          onChangeText={(v) => set('name', v)}
          placeholder={t('trips.namePlaceholder')}
          invalid={!!errors.name}
          autoFocus={!initial}
        />
      </FormField>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <FormField label={t('trips.origin')} error={err('origin')}>
            <Input value={form.origin} onChangeText={(v) => set('origin', v)} placeholder={t('trips.originPlaceholder')} invalid={!!errors.origin} />
          </FormField>
        </View>
        <View style={{ flex: 1 }}>
          <FormField label={t('trips.destination')} error={err('destination')}>
            <Input
              value={form.destination}
              onChangeText={(v) => set('destination', v)}
              placeholder={t('trips.destinationPlaceholder')}
              invalid={!!errors.destination}
            />
          </FormField>
        </View>
      </View>
      <FormField label={t('trips.days')} error={err('days')}>
        <Stepper value={form.days} min={1} max={MAX_TRIP_DAYS} onChange={(v) => set('days', v)} format={(v) => t('common.days', { count: v })} />
      </FormField>
      {initial && form.days < initial.days && <Banner icon="information-circle" text={t('trips.shrinkWarning')} />}
      <FormField label={t('trips.startDate')} optionalLabel={t('common.optional')} hint={t('trips.startDateHint')} error={err('startDate')}>
        <DateField value={form.startDate} onChange={(v) => set('startDate', v)} rangeDays={form.days} />
      </FormField>
    </FormScreen>
  );
}
