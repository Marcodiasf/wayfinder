/**
 * Interface mínima da base de dados usada pelos repositórios.
 * Corresponde a um subconjunto de `SQLiteDatabase` (expo-sqlite), o que permite
 * testar os repositórios em Node com outra implementação de SQLite.
 */
export type SqlParam = string | number | null;

export interface Db {
  execAsync(source: string): Promise<void>;
  runAsync(source: string, params: SqlParam[]): Promise<{ lastInsertRowId: number; changes: number }>;
  getAllAsync<T>(source: string, params: SqlParam[]): Promise<T[]>;
  getFirstAsync<T>(source: string, params: SqlParam[]): Promise<T | null>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
}
