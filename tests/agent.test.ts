import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { planItinerary } from '../src/domain/itinerary';
import type { Poi, Trip } from '../src/domain/types';
import { buildAgentRequest, parseAgentResponse } from '../src/services/agent';

const trip: Trip = { id: 1, name: 'Roma', origin: 'Lisboa', destination: 'Roma', days: 3, startDate: null, createdAt: '', updatedAt: '' };
const poi = (id: number, name: string, pinnedDay: number | null = null): Poi => ({
  id, tripId: 1, name, address: null, coordinates: { latitude: 41.89 + id * 0.001, longitude: 12.49 }, category: 'monument',
  favorite: id === 1, visited: false, visitedAt: null, pinnedDay, notes: 'nota privada', createdAt: '', updatedAt: '',
});

describe('agente IA', () => {
  it('monta o pedido com o contexto necessário e sem notas privadas', () => {
    const pois = [poi(1, 'Coliseu', 2), poi(2, 'Panteão')];
    const plan = planItinerary({ days: 3, pois, lodgings: [] });
    const req = buildAgentRequest({ trip, pois, lodgings: [], plan, modes: {}, settings: { language: 'pt-PT', units: 'metric' }, action: 'suggest', message: 'ignorado' });
    assert.equal(req.language, 'pt-PT');
    assert.equal(req.message, undefined, 'a mensagem só vai no modo conversa');
    assert.equal(req.trip.pois[0].plannedDay, 2);
    assert.ok(!JSON.stringify(req).includes('nota privada'));
    assert.equal(req.trip.days_plan.length, 3);
  });

  it('valida e limpa a resposta', () => {
    const r = parseAgentResponse(
      {
        message: 'Olá',
        suggestions: [
          { name: 'Fontana di Trevi', category: 'monument', reason: 'Icónica', day: 2 },
          { name: 'coliseu', category: 'monument', reason: 'repetido', day: 1 },
          { name: 'Trastevere', category: 'inventada', reason: 'Bairro', day: 9 },
          { name: '', category: 'museum' },
        ],
        dayChanges: [{ poiId: 2, day: 3, reason: 'perto' }, { poiId: 99, day: 1, reason: 'não existe' }],
        transport: [{ day: 1, mode: 'transit', advice: 'Metro linha B' }, { day: 5, mode: 'walking', advice: 'x' }, { day: 2, mode: 'jetpack', advice: 'x' }],
      },
      { days: 3, poiIds: new Set([1, 2]), existingNames: ['Coliseu'] },
    );
    assert.deepEqual(r.suggestions.map((s) => [s.name, s.category, s.day]), [['Fontana di Trevi', 'monument', 2], ['Trastevere', 'other', null]]);
    assert.deepEqual(r.dayChanges, [{ poiId: 2, day: 3, reason: 'perto' }]);
    assert.deepEqual(r.transport, [{ day: 1, mode: 'transit', advice: 'Metro linha B' }]);
  });

  it('aguenta respostas malformadas', () => {
    const r = parseAgentResponse(null, { days: 1, poiIds: new Set(), existingNames: [] });
    assert.deepEqual(r, { message: '', suggestions: [], dayChanges: [], transport: [] });
  });
});
