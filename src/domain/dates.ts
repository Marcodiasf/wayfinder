/** Utilitários de datas da viagem. As datas são strings ISO `YYYY-MM-DD`, sem fuso horário. */

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidIsoDate(value: string): boolean {
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const [, y, m, d] = match.map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** Data ISO do dia `dayNumber` (1-based), a partir da data de início. */
export function dateForDay(startDate: string, dayNumber: number): string {
  const [y, m, d] = startDate.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + dayNumber - 1));
  return date.toISOString().slice(0, 10);
}

/** Data ISO do último dia da viagem. */
export function endDate(startDate: string, days: number): string {
  return dateForDay(startDate, days);
}

/** Formata uma data ISO no idioma indicado (ex.: "sáb., 20 de dez."). */
export function formatDate(iso: string, locale: string, options?: Intl.DateTimeFormatOptions): string {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    ...options,
  }).format(date);
}

export function todayIso(): string {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}
