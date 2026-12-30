import type { UserSettings } from '../../domain/types';
import { isUnitSystem } from '../../domain/units';
import { isLanguageCode } from '../../i18n/languages';
import type { Db } from '../types';

export const DEFAULT_AUTO_VISIT_RADIUS_M = 50;

export function createSettingsRepo(db: Db) {
  return {
    /** Lê as definições guardadas; `fallback` cobre o que ainda não existir (primeira execução). */
    async load(fallback: UserSettings): Promise<UserSettings> {
      const rows = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM settings', []);
      const map = new Map(rows.map((r) => [r.key, r.value]));
      const language = map.get('language');
      const units = map.get('units');
      const radius = Number(map.get('autoVisitRadiusM'));
      const autoVisit = map.get('autoVisitEnabled');
      return {
        language: isLanguageCode(language) ? language : fallback.language,
        units: isUnitSystem(units) ? units : fallback.units,
        autoVisitRadiusM: Number.isFinite(radius) && radius > 0 ? radius : fallback.autoVisitRadiusM,
        autoVisitEnabled: autoVisit === undefined ? fallback.autoVisitEnabled : autoVisit === 'true',
      };
    },

    async save<K extends keyof UserSettings>(key: K, value: UserSettings[K]): Promise<void> {
      await db.runAsync(
        'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
        [key, String(value)],
      );
    },
  };
}

export type SettingsRepo = ReturnType<typeof createSettingsRepo>;
