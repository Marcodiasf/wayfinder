import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { boundsOf, centroid, distanceMeters, isValidCoordinates } from '../src/domain/geo';
import { categoryFromOsm, parseNominatimResults } from '../src/services/geocoding';

describe('geografia', () => {
  const coliseu = { latitude: 41.8902, longitude: 12.4922 };
  const panteao = { latitude: 41.8986, longitude: 12.4769 };

  it('calcula distâncias em linha reta', () => {
    const d = distanceMeters(coliseu, panteao);
    assert.ok(d > 1500 && d < 1650, `distância inesperada: ${d}`);
    assert.equal(distanceMeters(coliseu, coliseu), 0);
  });

  it('calcula a caixa e o centro', () => {
    assert.deepEqual(boundsOf([coliseu, panteao]), [12.4769, 41.8902, 12.4922, 41.8986]);
    assert.equal(boundsOf([]), null);
    const c = centroid([coliseu, panteao])!;
    assert.ok(Math.abs(c.latitude - 41.8944) < 1e-4);
  });

  it('valida coordenadas', () => {
    assert.ok(isValidCoordinates(coliseu));
    assert.ok(!isValidCoordinates({ latitude: 91, longitude: 0 }));
    assert.ok(!isValidCoordinates(null));
  });
});

describe('pesquisa de locais', () => {
  it('converte resultados do Nominatim e remove duplicados', () => {
    const results = parseNominatimResults([
      {
        osm_type: 'way', osm_id: 1, lat: '41.8902', lon: '12.4922', name: 'Coliseu', category: 'tourism', type: 'attraction',
        address: { road: 'Piazza del Colosseo', city: 'Roma', country: 'Itália' },
      },
      { osm_type: 'way', osm_id: 1, lat: '41.8902', lon: '12.4922', name: 'Coliseu' },
      { place_id: 7, lat: '41.9', lon: '12.47', name: '', display_name: 'Via del Corso, Roma', address: { road: 'Via del Corso', house_number: '1', city: 'Roma' } },
      { name: 'Sem coordenadas' },
    ]);
    assert.equal(results.length, 2);
    assert.deepEqual(results[0], {
      id: 'way1',
      name: 'Coliseu',
      address: 'Piazza del Colosseo, Roma, Itália',
      coordinates: { latitude: 41.8902, longitude: 12.4922 },
      suggestedCategory: 'monument',
    });
    assert.equal(results[1].name, 'Via del Corso');
    assert.equal(results[1].address, 'Via del Corso 1, Roma');
  });

  it('sugere categorias a partir das etiquetas OSM', () => {
    assert.equal(categoryFromOsm('tourism', 'museum'), 'museum');
    assert.equal(categoryFromOsm('amenity', 'restaurant'), 'restaurant');
    assert.equal(categoryFromOsm('amenity', 'pub'), 'nightlife');
    assert.equal(categoryFromOsm('leisure', 'park'), 'nature');
    assert.equal(categoryFromOsm('shop', 'clothes'), 'shopping');
    assert.equal(categoryFromOsm('highway', 'residential'), null);
  });
});

describe('rotas', () => {
  it('lê a resposta GeoJSON do OpenRouteService', async () => {
    const { parseOrsGeoJson, routeCacheKey } = await import('../src/services/routing');
    const r = parseOrsGeoJson({
      features: [
        {
          geometry: { coordinates: [[12.49, 41.89], [12.48, 41.9]] },
          properties: { summary: { distance: 1600, duration: 1200 }, segments: [{ distance: 1600, duration: 1200 }] },
        },
      ],
    });
    assert.equal(r.distanceM, 1600);
    assert.equal(r.geometry.length, 2);
    assert.deepEqual(r.legs, [{ distanceM: 1600, durationS: 1200 }]);
    assert.equal(routeCacheKey('taxi', [{ latitude: 1, longitude: 2 }]), routeCacheKey('car', [{ latitude: 1, longitude: 2 }]));
    assert.throws(() => parseOrsGeoJson({ features: [] }));
  });
});
