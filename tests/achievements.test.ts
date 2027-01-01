import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { computeAchievements, currentStreak, levelFor, nextMedal, type TripProgress } from '../src/domain/achievements';

const trip = (over: Partial<TripProgress>): TripProgress => ({
  tripId: 1, name: 'Roma', exploredM: 0, percent: null, streetsExplored: 0, poisVisited: 0, poisTotal: 0, ...over,
});

describe('conquistas', () => {
  it('calcula o nível e o que falta', () => {
    assert.equal(levelFor(0).level, 1);
    const l = levelFor(3000);
    assert.equal(l.level, 2);
    assert.equal(l.id, 'stroller');
    assert.equal(Math.round(l.remainingM), 2000);
    assert.equal(l.nextLevel, 3);
    const max = levelFor(500_000);
    assert.equal(max.level, 8);
    assert.equal(max.nextLevel, null);
    assert.equal(max.progress, 1);
  });

  it('conta dias seguidos até hoje ou ontem', () => {
    const now = new Date(2027, 0, 10, 18);
    const d = (day: number, h = 12) => new Date(2027, 0, day, h).getTime();
    assert.equal(currentStreak([d(10), d(9), d(8), d(6)], now), 3);
    assert.equal(currentStreak([d(9), d(8)], now), 2, 'ainda conta se foi ontem');
    assert.equal(currentStreak([d(7)], now), 0);
  });

  it('atribui medalhas e escolhe a próxima', () => {
    const now = new Date(2027, 0, 10, 18);
    const a = computeAchievements({
      trips: [trip({ exploredM: 12_500, percent: 34, streetsExplored: 40, poisVisited: 9 }), trip({ tripId: 2, exploredM: 2000, percent: 8, poisVisited: 3 })],
      trackTimestamps: [new Date(2027, 0, 10, 7, 30).getTime()],
      now,
    });
    const byId = Object.fromEntries(a.medals.map((m) => [m.id, m]));
    assert.equal(a.totalM, 14_500);
    assert.equal(a.level.level, 3);
    assert.ok(byId.firstSteps.earned && byId.tenKm.earned && byId.neighborhood.earned && byId.earlyBird.earned);
    assert.ok(!byId.halfCity.earned && !byId.nightOwl.earned && !byId.marathon.earned);
    assert.equal(byId.collector.value, 12);
    assert.equal(nextMedal(a.medals)?.id, 'halfCity', '34% de 50% é a mais adiantada');
  });
});
