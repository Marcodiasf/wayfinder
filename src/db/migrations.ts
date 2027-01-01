import type { Db } from './types';

/**
 * Migrações versionadas com `PRAGMA user_version`.
 * Para alterar o esquema, acrescenta uma nova entrada no fim (nunca edites uma já publicada).
 *
 * A distribuição e a ordem das paragens (Fase 3) são calculadas a partir dos pontos,
 * por isso não são guardadas: só o transporte escolhido à mão e a cache das rotas.
 *
 * Fase 5 (v3): `track_sessions` e `track_points`. Fase 5 completa (v4): `street_areas` e `explored_streets`.
 */
export const MIGRATIONS: string[] = [
  // v1 – Fase 1: definições, viagens, alojamentos e pontos de interesse.
  `
  CREATE TABLE settings (
    key   TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );

  CREATE TABLE trips (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT    NOT NULL,
    origin      TEXT    NOT NULL,
    destination TEXT    NOT NULL,
    days        INTEGER NOT NULL CHECK (days >= 1),
    start_date  TEXT,
    created_at  TEXT    NOT NULL,
    updated_at  TEXT    NOT NULL
  );

  CREATE TABLE lodgings (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    trip_id    INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    name       TEXT    NOT NULL,
    address    TEXT,
    latitude   REAL,
    longitude  REAL,
    from_day   INTEGER NOT NULL,
    to_day     INTEGER NOT NULL,
    created_at TEXT    NOT NULL,
    updated_at TEXT    NOT NULL,
    CHECK (to_day >= from_day)
  );
  CREATE INDEX idx_lodgings_trip ON lodgings(trip_id);

  CREATE TABLE pois (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    trip_id    INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    name       TEXT    NOT NULL,
    address    TEXT,
    latitude   REAL,
    longitude  REAL,
    category   TEXT    NOT NULL,
    favorite   INTEGER NOT NULL DEFAULT 0,
    visited    INTEGER NOT NULL DEFAULT 0,
    visited_at TEXT,
    pinned_day INTEGER,
    notes      TEXT,
    created_at TEXT    NOT NULL,
    updated_at TEXT    NOT NULL
  );
  CREATE INDEX idx_pois_trip ON pois(trip_id);
  `,

  // v2 – Fase 3: transporte escolhido por dia e cache das rotas calculadas.
  `
  CREATE TABLE itinerary_modes (
    trip_id INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    day     INTEGER NOT NULL,
    mode    TEXT    NOT NULL,
    PRIMARY KEY (trip_id, day)
  );

  CREATE TABLE route_cache (
    key        TEXT PRIMARY KEY NOT NULL,
    data       TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  `,

  // v3 – Fase 5: percursos registados (sessões de exploração e pontos GPS).
  `
  CREATE TABLE track_sessions (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    trip_id    INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    started_at TEXT    NOT NULL,
    ended_at   TEXT
  );

  CREATE TABLE track_points (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id  INTEGER NOT NULL REFERENCES track_sessions(id) ON DELETE CASCADE,
    trip_id     INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    latitude    REAL    NOT NULL,
    longitude   REAL    NOT NULL,
    accuracy    REAL,
    recorded_at INTEGER NOT NULL
  );
  CREATE INDEX idx_track_points_trip ON track_points(trip_id, recorded_at);
  CREATE INDEX idx_track_points_session ON track_points(session_id, recorded_at);
  `,

  // v4 – Fase 5 completa: ruas reais da zona da viagem (OpenStreetMap) e ruas exploradas.
  `
  CREATE TABLE street_areas (
    trip_id    INTEGER PRIMARY KEY REFERENCES trips(id) ON DELETE CASCADE,
    west       REAL NOT NULL,
    south      REAL NOT NULL,
    east       REAL NOT NULL,
    north      REAL NOT NULL,
    streets    TEXT NOT NULL,
    fetched_at TEXT NOT NULL
  );

  CREATE TABLE explored_streets (
    trip_id    INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    way_id     INTEGER NOT NULL,
    name       TEXT,
    first_seen TEXT NOT NULL,
    PRIMARY KEY (trip_id, way_id)
  );
  `,
];

export async function migrate(db: Db): Promise<void> {
  // As chaves estrangeiras têm de ser ativadas em cada ligação.
  await db.execAsync('PRAGMA foreign_keys = ON;');
  // A tarefa de GPS em segundo plano abre uma segunda ligação: WAL + espera evitam "database is locked".
  await db.execAsync('PRAGMA journal_mode = WAL;');
  await db.execAsync('PRAGMA busy_timeout = 5000;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version', []);
  let version = row?.user_version ?? 0;

  while (version < MIGRATIONS.length) {
    const sql = MIGRATIONS[version];
    const next = version + 1;
    await db.withTransactionAsync(async () => {
      await db.execAsync(sql);
      await db.execAsync(`PRAGMA user_version = ${next}`);
    });
    version = next;
  }
}
