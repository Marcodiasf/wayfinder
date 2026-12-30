import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { migrate } from '../src/db/migrations';
import { createTracksRepo } from '../src/db/repositories/tracks';
import { createTripsRepo } from '../src/db/repositories/trips';
import { buildSegments, exploredDistanceMeters, poisReached, selectPointsToStore, type TrackPoint } from '../src/domain/tracking';
import type { Poi } from '../src/domain/types';
import { createNodeDb } from './helpers/nodeDb';

// ~11 m por cada 0,0001° de latitude.
const pt = (i: number, t: number, accuracy: number | null = 5): TrackPoint => ({ latitude: 38.7 + i * 0.0001, longitude: -9.14, accuracy, timestamp: t * 1000 });

describe('exploração', () => {
  it('ignora leituras imprecisas, repetidas e fora de ordem', () => {
    const last = pt(0, 0);
    const kept = selectPointsToStore(last, [pt(1, 10), pt(1.2, 12), pt(3, 30, 80), pt(4, 40), pt(5, -5)]);
    assert.deepEqual(kept.map((p) => p.timestamp / 1000), [10, 40]);
  });

  it('corta o percurso em pausas longas, saltos e velocidade de carro', () => {
    const walk = [pt(0, 0), pt(1, 10), pt(2, 20)];
    const afterPause = [pt(3, 500), pt(4, 510)];
    const car = [pt(40, 520), pt(80, 530)]; // ~440 m em 10 s
    const segs = buildSegments([...walk, ...afterPause, ...car]);
    assert.equal(segs.length, 2);
    assert.equal(segs[0].length, 3);
    const d = exploredDistanceMeters(segs);
    assert.ok(d > 30 && d < 36, `distância ${d}`);
  });

  it('deteta pontos de interesse alcançados', () => {
    const base: Omit<Poi, 'id' | 'coordinates' | 'visited'> = {
      tripId: 1, name: 'x', address: null, category: 'other', favorite: false, visitedAt: null, pinnedDay: null, notes: null, createdAt: '', updatedAt: '',
    };
    const pois: Poi[] = [
      { ...base, id: 1, visited: false, coordinates: { latitude: 38.7003, longitude: -9.14 } },
      { ...base, id: 2, visited: true, coordinates: { latitude: 38.7, longitude: -9.14 } },
      { ...base, id: 3, visited: false, coordinates: { latitude: 38.71, longitude: -9.14 } },
      { ...base, id: 4, visited: false, coordinates: null },
    ];
    assert.deepEqual(poisReached(pois, [{ latitude: 38.7, longitude: -9.14 }], 50), [1]);
  });

  it('guarda sessões e pontos na base de dados', async () => {
    const db = createNodeDb();
    await migrate(db);
    const tripId = await createTripsRepo(db).create({ name: 'T', origin: 'A', destination: 'B', days: 1, startDate: null });
    const repo = createTracksRepo(db);
    assert.equal(await repo.getActive(), null);

    const s1 = await repo.startSession(tripId);
    assert.deepEqual(await repo.getActive(), s1);
    await repo.addPoints(s1, [pt(0, 0), pt(1, 10)]);
    assert.equal((await repo.lastPoint(s1.sessionId))?.timestamp, 10_000);
    await repo.endActive();
    assert.equal(await repo.getActive(), null);

    const s2 = await repo.startSession(tripId);
    await repo.addPoints(s2, [pt(5, 100)]);
    assert.deepEqual((await repo.pointsBySession(tripId)).map((s) => s.length), [2, 1]);

    await repo.deleteForTrip(tripId);
    assert.deepEqual(await repo.pointsBySession(tripId), []);
    assert.deepEqual(await repo.getActive(), s2, 'a sessão em curso continua ativa');
    await repo.addPoints(s2, [pt(6, 110)]);
    assert.deepEqual((await repo.pointsBySession(tripId)).map((s) => s.length), [1]);
  });
});
