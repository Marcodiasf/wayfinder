import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

import { MIGRATIONS, migrate } from '../src/db/migrations';
import { createLodgingsRepo, daysWithoutLodging, overlappingDays } from '../src/db/repositories/lodgings';
import { createPoisRepo } from '../src/db/repositories/pois';
import { createSettingsRepo } from '../src/db/repositories/settings';
import { createTripsRepo } from '../src/db/repositories/trips';
import type { PoiInput } from '../src/domain/types';
import { createNodeDb } from './helpers/nodeDb';

const poi = (over: Partial<PoiInput> = {}): PoiInput => ({
  name: 'Coliseu',
  address: '  ',
  coordinates: null,
  category: 'monument',
  favorite: false,
  visited: false,
  pinnedDay: null,
  notes: null,
  ...over,
});

describe('base de dados', () => {
  let db: ReturnType<typeof createNodeDb>;
  let clock = 0;
  const now = () => new Date(Date.UTC(2026, 11, 15, 0, 0, clock++)).toISOString();

  beforeEach(async () => {
    db = createNodeDb();
    await migrate(db);
  });

  it('aplica as migrações uma vez e é idempotente', async () => {
    await migrate(db);
    const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version', []);
    assert.equal(row?.user_version, MIGRATIONS.length);
  });

  it('cria, lista e elimina viagens em cascata', async () => {
    const trips = createTripsRepo(db, now);
    const pois = createPoisRepo(db, now);
    const lodgings = createLodgingsRepo(db, now);
    const id = await trips.create({ name: ' Roma ', origin: 'Lisboa', destination: 'Roma', days: 4, startDate: '2027-03-10' });
    await pois.create(id, poi({ visited: true }));
    await pois.create(id, poi({ name: 'Panteão' }));
    await lodgings.create(id, { name: 'Hotel', address: null, coordinates: null, fromDay: 1, toDay: 4 });

    const [summary] = await trips.list();
    assert.equal(summary.name, 'Roma');
    assert.equal(summary.poiCount, 2);
    assert.equal(summary.visitedCount, 1);
    assert.equal(summary.lodgingCount, 1);

    await trips.remove(id);
    assert.equal((await pois.listByTrip(id)).length, 0);
    assert.equal((await lodgings.listByTrip(id)).length, 0);
  });

  it('guarda a data da primeira visita e limpa-a ao desmarcar', async () => {
    const trips = createTripsRepo(db, now);
    const pois = createPoisRepo(db, now);
    const tripId = await trips.create({ name: 'T', origin: 'A', destination: 'B', days: 2, startDate: null });
    const id = await pois.create(tripId, poi());
    assert.equal((await pois.get(id))?.address, null, 'morada em branco passa a null');

    await pois.setVisited(id, true);
    const first = (await pois.get(id))!.visitedAt;
    assert.ok(first);
    await pois.setVisited(id, true);
    assert.equal((await pois.get(id))!.visitedAt, first, 'não sobrescreve a primeira data');
    await pois.setVisited(id, false);
    assert.equal((await pois.get(id))!.visitedAt, null);

    await pois.setFavorite(id, true);
    const p = (await pois.get(id))!;
    assert.equal(p.favorite, true);
    assert.equal(p.visited, false, 'favorito é independente de visitado');
  });

  it('ao reduzir os dias, solta pontos fixados e ajusta alojamentos', async () => {
    const trips = createTripsRepo(db, now);
    const pois = createPoisRepo(db, now);
    const lodgings = createLodgingsRepo(db, now);
    const tripId = await trips.create({ name: 'T', origin: 'A', destination: 'B', days: 5, startDate: null });
    const keep = await pois.create(tripId, poi({ pinnedDay: 2 }));
    const drop = await pois.create(tripId, poi({ pinnedDay: 5 }));
    await lodgings.create(tripId, { name: 'L1', address: null, coordinates: null, fromDay: 1, toDay: 2 });
    await lodgings.create(tripId, { name: 'L2', address: null, coordinates: null, fromDay: 3, toDay: 5 });
    await lodgings.create(tripId, { name: 'L3', address: null, coordinates: null, fromDay: 5, toDay: 5 });

    await trips.update(tripId, { name: 'T', origin: 'A', destination: 'B', days: 3, startDate: null });

    assert.equal((await pois.get(keep))!.pinnedDay, 2);
    assert.equal((await pois.get(drop))!.pinnedDay, null);
    const ls = await lodgings.listByTrip(tripId);
    assert.deepEqual(
      ls.map((l) => [l.name, l.fromDay, l.toDay]),
      [['L1', 1, 2], ['L2', 3, 3], ['L3', 3, 3]],
    );
    assert.deepEqual(overlappingDays(ls, 3), [3]);
    assert.deepEqual(daysWithoutLodging(ls.slice(0, 1), 3), [3]);
  });

  it('guarda coordenadas quando existem (preparação da Fase 2)', async () => {
    const trips = createTripsRepo(db, now);
    const pois = createPoisRepo(db, now);
    const tripId = await trips.create({ name: 'T', origin: 'A', destination: 'B', days: 1, startDate: null });
    const id = await pois.create(tripId, poi({ coordinates: { latitude: 41.8902, longitude: 12.4922 } }));
    assert.deepEqual((await pois.get(id))!.coordinates, { latitude: 41.8902, longitude: 12.4922 });
  });

  it('lê e grava definições com valores por omissão', async () => {
    const settings = createSettingsRepo(db);
    const fallback = { language: 'en' as const, units: 'metric' as const, autoVisitRadiusM: 50, autoVisitEnabled: true };
    assert.deepEqual(await settings.load(fallback), fallback);
    await settings.save('language', 'pt-PT');
    await settings.save('units', 'imperial');
    await settings.save('language', 'es');
    await settings.save('autoVisitEnabled', false);
    assert.deepEqual(await settings.load(fallback), { language: 'es', units: 'imperial', autoVisitRadiusM: 50, autoVisitEnabled: false });
  });
});

describe('roteiro na base de dados', () => {
  it('guarda o transporte por dia e a cache de rotas', async () => {
    const { createItineraryRepo } = await import('../src/db/repositories/itinerary');
    const db = createNodeDb();
    await migrate(db);
    const trips = createTripsRepo(db);
    const tripId = await trips.create({ name: 'T', origin: 'A', destination: 'B', days: 2, startDate: null });
    let today = new Date('2027-01-01T00:00:00Z');
    const repo = createItineraryRepo(db, () => today);

    await repo.setMode(tripId, 1, 'cycling');
    await repo.setMode(tripId, 1, 'taxi');
    assert.deepEqual(await repo.getModes(tripId), { 1: 'taxi' });
    await repo.setMode(tripId, 1, null);
    assert.deepEqual(await repo.getModes(tripId), {});

    const route = { distanceM: 1, durationS: 2, geometry: [[1, 2]] as [number, number][], legs: [] };
    await repo.putCachedRoute('k', route);
    assert.deepEqual(await repo.getCachedRoute('k'), route);
    today = new Date('2027-03-01T00:00:00Z');
    assert.equal(await repo.getCachedRoute('k'), null, 'cache expira ao fim de 30 dias');

    await repo.setMode(tripId, 2, 'car');
    await trips.remove(tripId);
    assert.deepEqual(await repo.getModes(tripId), {});
  });
});
