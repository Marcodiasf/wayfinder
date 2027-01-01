import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { featuredTrip, tripStatus } from '../src/domain/tripStatus';
import type { Trip } from '../src/domain/types';

const trip = (id: number, startDate: string | null, days = 3, updatedAt = '2027-01-01'): Trip => ({
  id, name: `T${id}`, origin: 'A', destination: 'B', days, startDate, createdAt: updatedAt, updatedAt,
});

describe('estado da viagem', () => {
  it('sabe se está a decorrer, se é futura ou se terminou', () => {
    assert.deepEqual(tripStatus(trip(1, '2027-03-14', 4), '2027-03-15'), { kind: 'ongoing', day: 2 });
    assert.deepEqual(tripStatus(trip(1, '2027-03-14', 4), '2027-03-17'), { kind: 'ongoing', day: 4 });
    assert.deepEqual(tripStatus(trip(1, '2027-03-14', 4), '2027-03-10'), { kind: 'upcoming', daysUntil: 4 });
    assert.deepEqual(tripStatus(trip(1, '2027-03-14', 4), '2027-03-18'), { kind: 'finished' });
    assert.deepEqual(tripStatus(trip(1, null), '2027-03-18'), { kind: 'undated' });
  });

  it('escolhe a viagem em destaque', () => {
    const past = trip(1, '2026-10-01');
    const soon = trip(2, '2027-02-01');
    const later = trip(3, '2027-06-01');
    const nodate = trip(4, null);
    assert.equal(featuredTrip([past, later, soon, nodate], '2027-01-15')?.id, 2);
    assert.equal(featuredTrip([past, nodate], '2027-01-15')?.id, 4);
    assert.equal(featuredTrip([past], '2027-01-15')?.id, 1);
    assert.equal(featuredTrip([past, trip(5, '2027-01-14')], '2027-01-15')?.id, 5);
    assert.equal(featuredTrip([], '2027-01-15'), null);
  });
});
