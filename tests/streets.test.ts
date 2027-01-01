import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { migrate } from '../src/db/migrations';
import { createStreetsRepo } from '../src/db/repositories/streets';
import { createTripsRepo } from '../src/db/repositories/trips';
import { explorationStats, matchExplored, splitIntoPieces, tripArea, type Street } from '../src/domain/streets';
import type { TrackPoint } from '../src/domain/tracking';
import { overpassQuery, parseOverpass } from '../src/services/streets';
import { createNodeDb } from './helpers/nodeDb';

// Duas ruas paralelas em Lisboa, ~100 m cada, separadas ~110 m (0,001° de latitude).
const lon0 = -9.14;
const dLon100 = 100 / (111_320 * Math.cos((38.7 * Math.PI) / 180));
const streetA: Street = { wayId: 1, name: 'Rua A', highway: 'residential', geometry: [[lon0, 38.7], [lon0 + dLon100, 38.7]] };
const streetB: Street = { wayId: 2, name: 'Rua B', highway: 'residential', geometry: [[lon0, 38.701], [lon0 + dLon100, 38.701]] };
const walkA = (n: number): TrackPoint[] =>
  Array.from({ length: n }, (_, i) => ({ latitude: 38.70005, longitude: lon0 + (dLon100 * i) / (n - 1), accuracy: 5, timestamp: i * 10_000 }));

describe('ruas exploradas', () => {
  it('divide as ruas em troços de ~25 m', () => {
    const pieces = splitIntoPieces([streetA]);
    assert.equal(pieces.length, 4);
    pieces.forEach((p) => assert.ok(Math.abs(p.lengthM - 25) < 1, `troço ${p.lengthM}`));
  });

  it('encaixa o percurso na rua certa e calcula a percentagem', () => {
    const pieces = splitIntoPieces([streetA, streetB]);
    const explored = matchExplored(pieces, walkA(11));
    const stats = explorationStats(pieces, explored);
    assert.equal(stats.streetsExplored, 1, 'só a rua A, a rua B fica a 110 m');
    assert.equal(stats.streetsTotal, 2);
    assert.ok(Math.abs(stats.percent - 50) < 1, `percentagem ${stats.percent}`);
  });

  it('atravessar uma rua só conta o troço do cruzamento', () => {
    const pieces = splitIntoPieces([streetA]);
    const crossing: TrackPoint[] = [38.6995, 38.7, 38.7005].map((lat, i) => ({ latitude: lat, longitude: lon0 + dLon100 * 0.1, accuracy: 5, timestamp: i }));
    assert.equal(matchExplored(pieces, crossing).size, 1);
  });

  it('limita a zona da viagem', () => {
    const small = tripArea([{ latitude: 38.7, longitude: -9.14 }])!;
    assert.ok(small[2] > small[0] && small[3] > small[1]);
    const huge = tripArea([{ latitude: 38.7, longitude: -9.3 }, { latitude: 38.9, longitude: -9.0 }])!;
    const sideLatM = (huge[3] - huge[1]) * 111_320;
    assert.ok(sideLatM <= 3501, `lado ${sideLatM}`);
    assert.equal(tripArea([]), null);
  });

  it('lê a resposta do Overpass e monta a pergunta', () => {
    const streets = parseOverpass({
      elements: [
        { type: 'way', id: 7, tags: { highway: 'footway', name: 'Escadinhas' }, geometry: [{ lat: 38.7, lon: -9.14 }, { lat: 38.7001, lon: -9.14 }] },
        { type: 'way', id: 8, tags: { highway: 'residential' }, geometry: [{ lat: 38.7, lon: -9.14 }] },
        { type: 'node', id: 9 },
      ],
    });
    assert.deepEqual(streets.map((s) => [s.wayId, s.name, s.highway]), [[7, 'Escadinhas', 'footway']]);
    assert.ok(overpassQuery([-9.15, 38.69, -9.13, 38.71]).includes('(38.69,-9.15,38.71,-9.13)'));
  });

  it('guarda a zona e as ruas exploradas', async () => {
    const db = createNodeDb();
    await migrate(db);
    const tripId = await createTripsRepo(db).create({ name: 'T', origin: 'A', destination: 'B', days: 1, startDate: null });
    let today = new Date('2027-01-01T00:00:00Z');
    const repo = createStreetsRepo(db, () => today);
    await repo.saveArea(tripId, [-9.15, 38.69, -9.13, 38.71], [streetA]);
    const area = (await repo.getArea(tripId))!;
    assert.equal(area.streets[0].name, 'Rua A');
    assert.equal(repo.isStale(area), false);
    today = new Date('2027-04-01T00:00:00Z');
    assert.equal(repo.isStale(area), true);

    await repo.markExplored(tripId, [{ wayId: 1, name: 'Rua A' }]);
    await repo.markExplored(tripId, [{ wayId: 1, name: 'Rua A' }, { wayId: 2, name: null }]);
    assert.deepEqual([...(await repo.exploredWayIds(tripId))].sort(), [1, 2]);
    await repo.clearExplored(tripId);
    assert.equal((await repo.exploredWayIds(tripId)).size, 0);
  });
});
