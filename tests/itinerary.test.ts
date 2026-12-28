import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { estimateRoute, orderStops, planItinerary, suggestMode } from '../src/domain/itinerary';
import type { Coordinates, Lodging, Poi } from '../src/domain/types';

let nextId = 1;
const poi = (name: string, c: Coordinates | null, pinnedDay: number | null = null): Poi => ({
  id: nextId++,
  tripId: 1,
  name,
  address: null,
  coordinates: c,
  category: 'other',
  favorite: false,
  visited: false,
  visitedAt: null,
  pinnedDay,
  notes: null,
  createdAt: '',
  updatedAt: '',
});
const lodging = (c: Coordinates | null, fromDay: number, toDay: number): Lodging => ({
  id: nextId++,
  tripId: 1,
  name: 'Hotel',
  address: null,
  coordinates: c,
  fromDay,
  toDay,
  createdAt: '',
  updatedAt: '',
});

// Dois grupos bem separados (~5 km): oeste e este.
const W = (dx: number) => ({ latitude: 41.9, longitude: 12.40 + dx });
const E = (dx: number) => ({ latitude: 41.9, longitude: 12.46 + dx });

describe('roteiro', () => {
  it('respeita pontos fixados e agrupa os restantes por proximidade', () => {
    const fixedEast = poi('Fixo este', E(0), 2);
    const pois = [poi('W1', W(0)), poi('W2', W(0.002)), poi('E1', E(0.002)), fixedEast, poi('W3', W(0.004)), poi('E2', E(0.004))];
    const plan = planItinerary({ days: 2, pois, lodgings: [lodging(W(0.001), 1, 1), lodging(E(0.001), 2, 2)] });
    const names = plan.days.map((d) => d.stops.map((s) => s.name).sort());
    assert.deepEqual(names, [['W1', 'W2', 'W3'], ['E1', 'E2', 'Fixo este']]);
    assert.ok(plan.days[1].stops.includes(fixedEast));
  });

  it('equilibra o número de paragens por dia', () => {
    const pois = Array.from({ length: 6 }, (_, i) => poi(`P${i}`, W(i * 0.001)));
    const plan = planItinerary({ days: 3, pois, lodgings: [] });
    assert.deepEqual(plan.days.map((d) => d.stops.length), [2, 2, 2]);
  });

  it('começa e acaba no alojamento e separa pontos sem localização', () => {
    const base = W(0);
    const noCoords = poi('Sem local', null, 1);
    const loose = poi('Solto', null);
    const plan = planItinerary({ days: 1, pois: [poi('A', W(0.003)), noCoords, loose], lodgings: [lodging(base, 1, 1)] });
    const d = plan.days[0];
    assert.deepEqual(d.waypoints[0], base);
    assert.deepEqual(d.waypoints[d.waypoints.length - 1], base);
    assert.equal(d.legsM.length, d.waypoints.length - 1);
    assert.deepEqual(d.unlocated, [noCoords]);
    assert.deepEqual(plan.unplaced, [loose]);
  });

  it('ordena as paragens pelo percurso mais curto', () => {
    // Pontos numa linha, dados fora de ordem; sem alojamento → percurso aberto de ponta a ponta.
    const pts = [poi('C', W(0.02)), poi('A', W(0)), poi('D', W(0.03)), poi('B', W(0.01))];
    const order = orderStops(pts, null).map((p) => p.name);
    assert.ok(order.join('') === 'ABCD' || order.join('') === 'DCBA', order.join(''));
  });

  it('é determinístico', () => {
    const pois = Array.from({ length: 9 }, (_, i) => poi(`P${i}`, { latitude: 41.9 + (i % 3) * 0.01, longitude: 12.45 + i * 0.003 }));
    const a = planItinerary({ days: 3, pois, lodgings: [] });
    const b = planItinerary({ days: 3, pois: [...pois].reverse(), lodgings: [] });
    assert.deepEqual(a.days.map((d) => d.stops.map((s) => s.id)), b.days.map((d) => d.stops.map((s) => s.id)));
  });

  it('sugere o transporte a partir das distâncias', () => {
    assert.equal(suggestMode([800, 1200, 1900]), 'walking');
    assert.equal(suggestMode([800, 3500, 2000]), 'cycling');
    assert.equal(suggestMode([8000, 9000]), 'taxi');
    assert.equal(suggestMode([30000, 30000]), 'car');
    assert.equal(suggestMode([]), 'walking');
  });

  it('estima distância e tempo sem rota real', () => {
    const e = estimateRoute(1000, 'walking');
    assert.equal(Math.round(e.distanceM), 1300);
    assert.equal(Math.round(e.durationS / 60), 16);
  });
});
