import { isCategoryId, type CategoryId } from '../domain/categories';
import type { Itinerary, TransportMode } from '../domain/itinerary';
import type { Lodging, Poi, Trip, UserSettings } from '../domain/types';

/**
 * Cliente do agente IA. A app nunca fala diretamente com a API do Claude:
 * chama a função `agent` no Supabase, que guarda a chave (ver supabase/functions/agent).
 *
 * Configuração em .env.local:
 *   EXPO_PUBLIC_AGENT_URL     https://<projeto>.supabase.co/functions/v1/agent
 *   EXPO_PUBLIC_SUPABASE_KEY  chave "publishable" do projeto (é pública por natureza)
 */

export type AgentAction = 'suggest' | 'reorganize' | 'transport' | 'chat';
export type AgentMode = TransportMode | 'transit';

export interface AgentSuggestion {
  name: string;
  category: CategoryId;
  reason: string;
  day: number | null;
}

export interface AgentDayChange {
  poiId: number;
  day: number | null;
  reason: string;
}

export interface AgentTransportTip {
  day: number;
  mode: AgentMode;
  advice: string;
}

export interface AgentResponse {
  message: string;
  suggestions: AgentSuggestion[];
  dayChanges: AgentDayChange[];
  transport: AgentTransportTip[];
}

export interface AgentTurn {
  role: 'user' | 'assistant';
  text: string;
}

export function agentConfig(): { url: string; key: string } | null {
  const url = process.env.EXPO_PUBLIC_AGENT_URL?.trim();
  const key = process.env.EXPO_PUBLIC_SUPABASE_KEY?.trim();
  if (!url || !key || url.includes('COLA_AQUI') || key.includes('COLA_AQUI')) return null;
  return { url, key };
}

export class AgentHttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const round = (n: number) => Math.round(n * 1e5) / 1e5;

/** Monta o pedido com o contexto da viagem (só o necessário, para gastar menos). */
export function buildAgentRequest(args: {
  trip: Trip;
  pois: Poi[];
  lodgings: Lodging[];
  plan: Itinerary;
  modes: Record<number, TransportMode>;
  settings: Pick<UserSettings, 'language' | 'units'>;
  action: AgentAction;
  message?: string;
  history?: AgentTurn[];
}) {
  const { trip, pois, lodgings, plan, modes, settings, action, message, history } = args;
  const plannedDay = new Map<number, number>();
  plan.days.forEach((d) => d.stops.forEach((s) => plannedDay.set(s.id, d.day)));

  return {
    language: settings.language,
    units: settings.units,
    action,
    message: action === 'chat' ? message?.trim().slice(0, 1000) : undefined,
    history: history?.slice(-6),
    trip: {
      name: trip.name,
      origin: trip.origin,
      destination: trip.destination,
      days: trip.days,
      startDate: trip.startDate,
      pois: pois.slice(0, 150).map((p) => ({
        id: p.id,
        name: p.name,
        category: p.category,
        favorite: p.favorite,
        visited: p.visited,
        pinnedDay: p.pinnedDay,
        plannedDay: plannedDay.get(p.id) ?? null,
        ...(p.coordinates ? { lat: round(p.coordinates.latitude), lon: round(p.coordinates.longitude) } : {}),
      })),
      lodgings: lodgings.map((l) => ({
        name: l.name,
        fromDay: l.fromDay,
        toDay: l.toDay,
        ...(l.coordinates ? { lat: round(l.coordinates.latitude), lon: round(l.coordinates.longitude) } : {}),
      })),
      days_plan: plan.days.map((d) => ({
        day: d.day,
        stops: d.stops.map((s) => s.name),
        mode: modes[d.day] ?? d.suggestedMode,
        distanceKm: d.stops.length ? Math.round(d.straightDistanceM / 100) / 10 : null,
      })),
    },
  };
}

export type AgentRequest = ReturnType<typeof buildAgentRequest>;

export async function callAgent(request: AgentRequest, signal?: AbortSignal): Promise<unknown> {
  const config = agentConfig();
  if (!config) throw new Error('agent not configured');
  const res = await fetch(config.url, {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      // A chave "publishable" vai no cabeçalho apikey (o Authorization fica reservado a sessões de utilizador).
      apikey: config.key,
    },
    body: JSON.stringify(request),
  });
  if (!res.ok) {
    let message = `agent ${res.status}`;
    try {
      const body = (await res.json()) as { error?: string; message?: string; msg?: string };
      message = body.error ?? body.message ?? body.msg ?? message;
    } catch {
      // sem JSON
    }
    throw new AgentHttpError(res.status, message);
  }
  return res.json();
}

const MODES: AgentMode[] = ['walking', 'cycling', 'transit', 'taxi', 'car'];

/**
 * Valida a resposta do agente: tudo o que não respeitar os limites da viagem é descartado
 * (categorias desconhecidas viram "outros", dias fora do intervalo são ignorados,
 * mudanças para pontos que não existem são removidas, sugestões repetidas também).
 */
export function parseAgentResponse(raw: unknown, ctx: { days: number; poiIds: Set<number>; existingNames: string[] }): AgentResponse {
  const r = (raw ?? {}) as Record<string, unknown>;
  const str = (v: unknown, max = 600) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const day = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= ctx.days ? v : null);
  const arr = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);
  const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const seen = new Set(ctx.existingNames.map(norm));

  const suggestions: AgentSuggestion[] = [];
  for (const s of arr(r.suggestions)) {
    const name = str(s.name, 120);
    if (!name || seen.has(norm(name))) continue;
    seen.add(norm(name));
    suggestions.push({
      name,
      category: isCategoryId(s.category) ? s.category : 'other',
      reason: str(s.reason, 300),
      day: day(s.day),
    });
  }

  const dayChanges: AgentDayChange[] = arr(r.dayChanges)
    .filter((c) => typeof c.poiId === 'number' && ctx.poiIds.has(c.poiId))
    .map((c) => ({ poiId: c.poiId as number, day: day(c.day), reason: str(c.reason, 300) }));

  const transport: AgentTransportTip[] = arr(r.transport)
    .filter((t) => day(t.day) !== null && MODES.includes(t.mode as AgentMode) && str(t.advice))
    .map((t) => ({ day: t.day as number, mode: t.mode as AgentMode, advice: str(t.advice, 400) }));

  return { message: str(r.message, 2000), suggestions: suggestions.slice(0, 8), dayChanges, transport };
}

/** Texto curto da resposta para o histórico da conversa (contexto das perguntas seguintes). */
export function summarizeForHistory(r: AgentResponse): string {
  const parts = [r.message];
  if (r.suggestions.length) parts.push(`Suggested: ${r.suggestions.map((s) => s.name).join(', ')}`);
  return parts.join('\n').slice(0, 1500);
}
