// Wayfinder – agente IA (Supabase Edge Function, Deno).
//
// A app envia o contexto da viagem e o pedido do utilizador; esta função chama a API do Claude
// e devolve uma resposta estruturada em JSON (mensagem, sugestões de pontos, mudanças de dia, transportes).
// A chave da API do Claude fica só aqui, como segredo do Supabase: nunca dentro da app.
//
// Segredos (Supabase → Edge Functions → Secrets):
//   ANTHROPIC_API_KEY   obrigatório
//   AGENT_MODEL         opcional (por omissão: claude-sonnet-5-6)
//
// Acesso: só pedidos com a chave "publishable" do projeto (cabeçalho `apikey`) chegam ao código;
// a verificação é feita pelo withSupabase. Na função, a opção "Verify JWT" fica desligada.
//
// Ficheiro único, para se poder colar diretamente no editor do Supabase.

import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { withSupabase } from 'jsr:@supabase/server@^1';

const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';
const DEFAULT_MODEL = 'claude-sonnet-5-6';
const MAX_POIS = 150;
const MAX_MESSAGE_CHARS = 1000;
const MAX_HISTORY = 6;

const CATEGORIES = ['museum', 'restaurant', 'monument', 'nature', 'nightlife', 'shopping', 'other'];
const MODES = ['walking', 'cycling', 'transit', 'taxi', 'car'];
const LANGUAGE_NAMES: Record<string, string> = {
  'pt-PT': 'European Portuguese (português de Portugal, not Brazilian)',
  es: 'Spanish (Spain)',
  en: 'English',
};

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface AgentRequest {
  language: string;
  units: 'metric' | 'imperial';
  action: 'suggest' | 'reorganize' | 'transport' | 'chat';
  message?: string;
  history?: { role: 'user' | 'assistant'; text: string }[];
  trip: {
    name: string;
    origin: string;
    destination: string;
    days: number;
    startDate: string | null;
    pois: { id: number; name: string; category: string; favorite: boolean; visited: boolean; pinnedDay: number | null; plannedDay: number | null; lat?: number; lon?: number }[];
    lodgings: { name: string; fromDay: number; toDay: number; lat?: number; lon?: number }[];
    days_plan?: { day: number; stops: string[]; mode: string; distanceKm: number | null }[];
  };
}

// Formato da resposta (structured outputs: output_config.format com JSON Schema).
// Dias: inteiro 1..N, ou 0 quando não há dia (a app trata 0 como "sem dia").
const RESPONSE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['message', 'suggestions', 'dayChanges', 'transport'],
  properties: {
    message: {
      type: 'string',
      description: 'Short, friendly answer (max ~120 words) in the requested language. No markdown headings.',
    },
    suggestions: {
      type: 'array',
      description: 'New points of interest to add (at most 8). Only real, well-known places in or near the destination. Never repeat existing points.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'category', 'reason', 'day'],
        properties: {
          name: { type: 'string', description: 'Official place name, as it would be found on OpenStreetMap.' },
          category: { type: 'string', enum: CATEGORIES },
          reason: { type: 'string', description: 'One short sentence, in the requested language.' },
          day: { type: 'integer', description: 'Suggested day (1..days), or 0 for no particular day.' },
        },
      },
    },
    dayChanges: {
      type: 'array',
      description: 'Proposed changes of day for existing points (use their id), at most 10. Only when there is a clear reason (opening days, proximity, balance).',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['poiId', 'day', 'reason'],
        properties: {
          poiId: { type: 'integer' },
          day: { type: 'integer', description: 'New day (1..days), or 0 to let the app decide.' },
          reason: { type: 'string' },
        },
      },
    },
    transport: {
      type: 'array',
      description: 'Transport advice per day. "transit" means metro, bus, tram or train: name the lines or stations when you are confident.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['day', 'mode', 'advice'],
        properties: {
          day: { type: 'integer' },
          mode: { type: 'string', enum: MODES },
          advice: { type: 'string', description: 'One or two sentences, in the requested language.' },
        },
      },
    },
  },
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

function validate(body: unknown): AgentRequest | string {
  const b = body as Partial<AgentRequest>;
  if (!b || typeof b !== 'object') return 'invalid body';
  if (!b.trip || typeof b.trip.destination !== 'string') return 'missing trip';
  if (!['suggest', 'reorganize', 'transport', 'chat'].includes(b.action as string)) return 'invalid action';
  if (!Array.isArray(b.trip.pois) || b.trip.pois.length > MAX_POIS) return 'too many points';
  if (b.message && b.message.length > MAX_MESSAGE_CHARS) return 'message too long';
  return b as AgentRequest;
}

function buildPrompt(req: AgentRequest): { system: string; messages: { role: string; content: string }[] } {
  const lang = LANGUAGE_NAMES[req.language] ?? 'English';
  const system = [
    'You are the travel assistant inside Wayfinder, a trip-planning app.',
    `Always write every text field in ${lang}.`,
    `Use ${req.units === 'imperial' ? 'miles and feet' : 'kilometres and metres'} when mentioning distances.`,
    'The app spreads points across days automatically (respecting pinned days) and orders each day from the place to stay.',
    'You can: suggest new points (with category and a one-sentence reason), propose moving existing points to another day',
    '(dayChanges, using their numeric id), and advise transport per day, including public transport (mode "transit").',
    'Be practical and specific to the destination; prefer places that fit the traveller\'s existing favourites.',
    'Do not invent opening hours or prices; if relevant, suggest checking them. Keep the message brief.',
    'Fill only the arrays relevant to the request; leave the others empty. Use 0 for "no day".',
  ].join(' ');

  const t = req.trip;
  const context = {
    trip: { name: t.name, from: t.origin, to: t.destination, days: t.days, startDate: t.startDate },
    placesToStay: t.lodgings,
    points: t.pois,
    currentPlan: t.days_plan ?? [],
  };

  const task: Record<AgentRequest['action'], string> = {
    suggest: 'Suggest 5 to 8 new points of interest worth adding, varied in category, that are not already in the list.',
    reorganize: 'Review the current plan. Propose dayChanges only where they clearly improve it (proximity, opening days, balance). Explain briefly.',
    transport: 'Advise the best way to get around on each day of the current plan, including metro/bus/tram/train when it is the best option.',
    chat: req.message ?? '',
  };

  const history = (req.history ?? []).slice(-MAX_HISTORY).map((h) => ({ role: h.role, content: h.text.slice(0, 2000) }));
  return {
    system,
    messages: [
      ...history,
      { role: 'user', content: `Trip data (JSON):\n${JSON.stringify(context)}\n\nRequest: ${task[req.action]}` },
    ],
  };
}

async function handle(request: Request): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'method not allowed' }, 405);

  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) return json({ error: 'server not configured: ANTHROPIC_API_KEY missing' }, 500);

  let parsed: AgentRequest | string;
  try {
    parsed = validate(await request.json());
  } catch {
    return json({ error: 'invalid JSON' }, 400);
  }
  if (typeof parsed === 'string') return json({ error: parsed }, 400);

  const { system, messages } = buildPrompt(parsed);
  const res = await fetch(ANTHROPIC_URL, {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2026-10-21',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: Deno.env.get('AGENT_MODEL') || DEFAULT_MODEL,
      max_tokens: 2000,
      system,
      messages,
      output_config: { format: { type: 'json_schema', schema: RESPONSE_SCHEMA } },
    }),
  });

  if (!res.ok) {
    const detail = await res.text();
    console.error('anthropic error', res.status, detail.slice(0, 500));
    return json({ error: `ai service error ${res.status}` }, 502);
  }

  const data = await res.json();
  // Uma recusa ou o limite de tokens podem cortar a resposta: nesses casos não há JSON válido.
  if (data.stop_reason && data.stop_reason !== 'end_turn') {
    console.error('anthropic stop_reason', data.stop_reason);
    return json({ error: `incomplete answer (${data.stop_reason})` }, 502);
  }
  const blocks: { type: string; text?: string }[] = data.content ?? [];
  const text = [...blocks].reverse().find((c) => c.type === 'text')?.text;
  if (!text) return json({ error: 'no structured answer' }, 502);
  try {
    return json(JSON.parse(text));
  } catch {
    console.error('invalid JSON from model', text.slice(0, 300));
    return json({ error: 'invalid structured answer' }, 502);
  }
}

export default {
  fetch: withSupabase({ auth: 'publishable' }, (request: Request) => handle(request)),
};
