/**
 * Unidades de medida. Internamente tudo é guardado em metros;
 * a conversão para o sistema do utilizador acontece apenas na apresentação.
 */
export type UnitSystem = 'metric' | 'imperial';

export const UNIT_SYSTEMS: readonly UnitSystem[] = ['metric', 'imperial'];

const METERS_PER_FOOT = 0.3048;
const METERS_PER_MILE = 1609.344;
/** Abaixo deste valor (≈ 0,1 mi) mostram-se pés em vez de milhas. */
const IMPERIAL_SMALL_LIMIT_M = 0.1 * METERS_PER_MILE;

export interface FormattedDistance {
  value: number;
  unit: 'm' | 'km' | 'ft' | 'mi';
}

export function isUnitSystem(value: unknown): value is UnitSystem {
  return value === 'metric' || value === 'imperial';
}

export function convertDistance(meters: number, system: UnitSystem): FormattedDistance {
  const m = Math.max(0, meters);
  if (system === 'metric') {
    if (m < 1000) return { value: Math.round(m), unit: 'm' };
    return { value: roundTo(m / 1000, m < 10_000 ? 1 : 0), unit: 'km' };
  }
  if (m < IMPERIAL_SMALL_LIMIT_M) return { value: Math.round(m / METERS_PER_FOOT), unit: 'ft' };
  const miles = m / METERS_PER_MILE;
  return { value: roundTo(miles, miles < 10 ? 1 : 0), unit: 'mi' };
}

/** Formata uma distância respeitando o separador decimal do idioma (ex.: "1,2 km" em pt-PT). */
export function formatDistance(meters: number, system: UnitSystem, locale: string): string {
  const { value, unit } = convertDistance(meters, system);
  const formatted = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value);
  return `${formatted} ${unit}`;
}

/** Valor de um raio curto (dezenas de metros) na unidade do utilizador: m ou ft. */
export function shortDistanceValue(meters: number, system: UnitSystem): { value: number; unit: 'm' | 'ft' } {
  return system === 'metric'
    ? { value: Math.round(meters), unit: 'm' }
    : { value: Math.round(meters / METERS_PER_FOOT), unit: 'ft' };
}

function roundTo(value: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}

/** Formata uma duração: "25 min", "1 h 05 min". As abreviaturas servem para pt, es e en. */
export function formatDuration(seconds: number): string {
  const totalMin = Math.max(1, Math.round(seconds / 60));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${String(m).padStart(2, '0')} min` : `${h} h`;
}
