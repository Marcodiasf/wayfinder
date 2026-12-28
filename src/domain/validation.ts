import { isValidIsoDate } from './dates';
import type { LodgingInput, PoiInput, TripInput } from './types';

export const MAX_TRIP_DAYS = 60;

/** Chaves de erro devolvidas pela validação; são traduzidas na camada de apresentação (`errors.*`). */
export type ValidationErrorKey =
  | 'required'
  | 'daysRange'
  | 'invalidDate'
  | 'dayOutOfRange'
  | 'dayOrder';

export type ValidationErrors<T> = Partial<Record<keyof T, ValidationErrorKey>>;

export function validateTrip(input: TripInput): ValidationErrors<TripInput> {
  const errors: ValidationErrors<TripInput> = {};
  if (!input.name.trim()) errors.name = 'required';
  if (!input.origin.trim()) errors.origin = 'required';
  if (!input.destination.trim()) errors.destination = 'required';
  if (!Number.isInteger(input.days) || input.days < 1 || input.days > MAX_TRIP_DAYS) {
    errors.days = 'daysRange';
  }
  if (input.startDate && !isValidIsoDate(input.startDate)) errors.startDate = 'invalidDate';
  return errors;
}

export function validatePoi(input: PoiInput, tripDays: number): ValidationErrors<PoiInput> {
  const errors: ValidationErrors<PoiInput> = {};
  if (!input.name.trim()) errors.name = 'required';
  if (input.pinnedDay !== null && (input.pinnedDay < 1 || input.pinnedDay > tripDays)) {
    errors.pinnedDay = 'dayOutOfRange';
  }
  return errors;
}

export function validateLodging(input: LodgingInput, tripDays: number): ValidationErrors<LodgingInput> {
  const errors: ValidationErrors<LodgingInput> = {};
  if (!input.name.trim()) errors.name = 'required';
  if (input.fromDay < 1 || input.fromDay > tripDays) errors.fromDay = 'dayOutOfRange';
  if (input.toDay < 1 || input.toDay > tripDays) errors.toDay = 'dayOutOfRange';
  else if (input.toDay < input.fromDay) errors.toDay = 'dayOrder';
  return errors;
}

export function hasErrors(errors: object): boolean {
  return Object.keys(errors).length > 0;
}
