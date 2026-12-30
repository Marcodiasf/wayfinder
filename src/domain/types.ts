import type { CategoryId } from './categories';
import type { LanguageCode } from '../i18n/languages';
import type { UnitSystem } from './units';

/** Coordenadas geográficas. Na Fase 1 ficam vazias; a Fase 2 preenche-as pela pesquisa de locais. */
export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface Trip {
  id: number;
  name: string;
  origin: string;
  destination: string;
  /** Número de dias da viagem (obrigatório). */
  days: number;
  /** Data de início opcional, ISO `YYYY-MM-DD`. Se existir, as datas de cada dia são calculadas. */
  startDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export type TripInput = Pick<Trip, 'name' | 'origin' | 'destination' | 'days' | 'startDate'>;

export interface TripSummary extends Trip {
  poiCount: number;
  visitedCount: number;
  lodgingCount: number;
}

export interface Poi {
  id: number;
  tripId: number;
  name: string;
  address: string | null;
  coordinates: Coordinates | null;
  category: CategoryId;
  favorite: boolean;
  visited: boolean;
  visitedAt: string | null;
  /** Dia fixado (1..days) ou null se o roteiro pode decidir. */
  pinnedDay: number | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export type PoiInput = Pick<
  Poi,
  'name' | 'address' | 'coordinates' | 'category' | 'favorite' | 'visited' | 'pinnedDay' | 'notes'
>;

export interface Lodging {
  id: number;
  tripId: number;
  name: string;
  address: string | null;
  coordinates: Coordinates | null;
  /** Primeiro dia (1-based) em que este alojamento é o ponto de partida. */
  fromDay: number;
  /** Último dia (inclusive). */
  toDay: number;
  createdAt: string;
  updatedAt: string;
}

export type LodgingInput = Pick<Lodging, 'name' | 'address' | 'coordinates' | 'fromDay' | 'toDay'>;

export interface UserSettings {
  language: LanguageCode;
  units: UnitSystem;
  /** Raio (em metros) para marcar um ponto como visitado automaticamente. */
  autoVisitRadiusM: number;
  /** Durante a exploração, marcar como visitados os pontos por onde se passa. */
  autoVisitEnabled: boolean;
}
