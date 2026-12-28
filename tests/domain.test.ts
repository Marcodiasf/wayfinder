import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { dateForDay, isValidIsoDate } from '../src/domain/dates';
import { EMPTY_FILTER, filterPois, sortPois } from '../src/domain/filters';
import type { Poi } from '../src/domain/types';
import { convertDistance, formatDistance } from '../src/domain/units';
import { validateLodging, validatePoi, validateTrip } from '../src/domain/validation';
import { languageFromDevice } from '../src/i18n/languages';
import en from '../src/i18n/locales/en';
import es from '../src/i18n/locales/es';
import ptPT from '../src/i18n/locales/pt-PT';

describe('unidades', () => {
  it('converte para métrico', () => {
    assert.deepEqual(convertDistance(850, 'metric'), { value: 850, unit: 'm' });
    assert.deepEqual(convertDistance(1234, 'metric'), { value: 1.2, unit: 'km' });
    assert.deepEqual(convertDistance(15_600, 'metric'), { value: 16, unit: 'km' });
  });
  it('converte para imperial', () => {
    assert.deepEqual(convertDistance(50, 'imperial'), { value: 164, unit: 'ft' });
    assert.deepEqual(convertDistance(1609.344, 'imperial'), { value: 1, unit: 'mi' });
    assert.deepEqual(convertDistance(32_000, 'imperial'), { value: 20, unit: 'mi' });
  });
  it('usa o separador decimal do idioma', () => {
    assert.equal(formatDistance(1234, 'metric', 'pt-PT'), '1,2 km');
    assert.equal(formatDistance(1234, 'metric', 'en'), '1.2 km');
  });
});

describe('datas', () => {
  it('calcula a data de cada dia, incluindo mudança de mês e ano', () => {
    assert.equal(dateForDay('2026-12-30', 1), '2026-12-30');
    assert.equal(dateForDay('2026-12-30', 3), '2027-01-01');
  });
  it('valida datas ISO', () => {
    assert.ok(isValidIsoDate('2028-02-29'));
    assert.ok(!isValidIsoDate('2027-02-29'));
    assert.ok(!isValidIsoDate('15/12/2026'));
  });
});

describe('validação', () => {
  it('viagem', () => {
    assert.deepEqual(validateTrip({ name: 'x', origin: 'a', destination: 'b', days: 3, startDate: null }), {});
    assert.deepEqual(validateTrip({ name: ' ', origin: 'a', destination: '', days: 0, startDate: '2027-13-01' }), {
      name: 'required',
      destination: 'required',
      days: 'daysRange',
      startDate: 'invalidDate',
    });
  });
  it('ponto e alojamento', () => {
    const p = { name: 'x', address: null, coordinates: null, category: 'other' as const, favorite: false, visited: false, notes: null };
    assert.deepEqual(validatePoi({ ...p, pinnedDay: 4 }, 3), { pinnedDay: 'dayOutOfRange' });
    assert.deepEqual(validateLodging({ name: 'h', address: null, coordinates: null, fromDay: 3, toDay: 2 }, 5), { toDay: 'dayOrder' });
  });
});

describe('filtros', () => {
  const base: Omit<Poi, 'id' | 'name' | 'category' | 'favorite' | 'visited' | 'pinnedDay'> = {
    tripId: 1, address: null, coordinates: null, visitedAt: null, notes: null, createdAt: '', updatedAt: '',
  };
  const pois: Poi[] = [
    { ...base, id: 1, name: 'Museu Vaticano', category: 'museum', favorite: true, visited: false, pinnedDay: 1 },
    { ...base, id: 2, name: 'Trattoria', category: 'restaurant', favorite: false, visited: true, pinnedDay: null },
    { ...base, id: 3, name: 'Panteão', category: 'monument', favorite: false, visited: false, pinnedDay: 2 },
  ];
  it('filtra por categoria, favoritos, estado, dia e texto sem acentos', () => {
    assert.deepEqual(filterPois(pois, { ...EMPTY_FILTER, categories: ['museum', 'monument'] }).map((p) => p.id), [1, 3]);
    assert.deepEqual(filterPois(pois, { ...EMPTY_FILTER, favoritesOnly: true }).map((p) => p.id), [1]);
    assert.deepEqual(filterPois(pois, { ...EMPTY_FILTER, visited: 'notVisited' }).map((p) => p.id), [1, 3]);
    assert.deepEqual(filterPois(pois, { ...EMPTY_FILTER, day: 'unpinned' }).map((p) => p.id), [2]);
    assert.deepEqual(filterPois(pois, { ...EMPTY_FILTER, day: 2 }).map((p) => p.id), [3]);
    assert.deepEqual(filterPois(pois, { ...EMPTY_FILTER, query: 'panteao' }).map((p) => p.id), [3]);
  });
  it('ordena por visitar, favoritos e nome', () => {
    assert.deepEqual(sortPois(pois, 'pt-PT').map((p) => p.id), [1, 3, 2]);
  });
});

describe('idiomas', () => {
  it('escolhe o idioma a partir do dispositivo', () => {
    assert.equal(languageFromDevice('pt'), 'pt-PT');
    assert.equal(languageFromDevice('es'), 'es');
    assert.equal(languageFromDevice('fr'), 'en');
    assert.equal(languageFromDevice(null), 'en');
  });

  const keys = (o: object, prefix = ''): string[] =>
    Object.entries(o).flatMap(([k, v]) => (typeof v === 'string' ? [prefix + k] : keys(v, `${prefix}${k}.`)));

  it('as três línguas têm as mesmas chaves e nenhuma tradução vazia', () => {
    const ref = keys(ptPT).sort();
    assert.deepEqual(keys(es).sort(), ref);
    assert.deepEqual(keys(en).sort(), ref);
    for (const locale of [ptPT, es, en]) {
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v)));
      assert.ok(flat(locale).every((s) => s.trim().length > 0));
    }
  });
});
