import fs from 'fs';
import path from 'path';
import { Pool, PoolConfig } from 'pg';
import { DEFAULT_ROOMS_SEED } from '../../seed/defaultRooms';

export interface PgQueryResult<TRow = Record<string, unknown>> {
  rows: TRow[];
  rowCount: number | null;
}

export interface PgClientLike {
  query<TRow = Record<string, unknown>>(
    text: string,
    params?: unknown[]
  ): Promise<PgQueryResult<TRow>>;
  release(): void;
}

export interface PgPoolLike {
  query<TRow = Record<string, unknown>>(
    text: string,
    params?: unknown[]
  ): Promise<PgQueryResult<TRow>>;
  connect(): Promise<PgClientLike>;
  end(): Promise<void>;
}

export function shouldEnablePostgresSsl(
  databaseUrl: string,
  env: NodeJS.ProcessEnv = process.env
): boolean {
  if (env.PGSSLMODE === 'disable') {
    return false;
  }
  return (
    env.NODE_ENV === 'production' ||
    env.PGSSLMODE === 'require' ||
    databaseUrl.includes('render.com') ||
    databaseUrl.includes('sslmode=require')
  );
}

export function buildPoolConfig(
  databaseUrl: string,
  env: NodeJS.ProcessEnv = process.env
): PoolConfig {
  const useSsl = shouldEnablePostgresSsl(databaseUrl, env);
  return {
    connectionString: databaseUrl,
    ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {})
  };
}

export function loadSchemaSql(): string {
  const candidates = [
    path.join(__dirname, 'schema.sql'),
    path.resolve(
      process.cwd(),
      'src/infrastructure/persistence/postgres/schema.sql'
    )
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return fs.readFileSync(candidate, 'utf-8');
    }
  }

  throw new Error('PostgreSQL schema.sql dosyası bulunamadı.');
}

export class PostgresDatabase {
  public readonly pool: PgPoolLike;

  constructor(poolOrUrl: string | PgPoolLike, env: NodeJS.ProcessEnv = process.env) {
    if (typeof poolOrUrl === 'string') {
      this.pool = new Pool(buildPoolConfig(poolOrUrl, env));
    } else {
      this.pool = poolOrUrl;
    }
  }

  public async initialize(): Promise<void> {
    const schemaSql = loadSchemaSql();
    await this.pool.query(schemaSql);

    const countResult = await this.pool.query<{ count: string | number }>(
      'SELECT COUNT(*)::int AS count FROM rooms'
    );
    const existingCount = Number(countResult.rows[0]?.count ?? 0);

    if (existingCount === 0) {
      for (const room of DEFAULT_ROOMS_SEED) {
        await this.pool.query(
          `INSERT INTO rooms (id, room_number, name, type, capacity, price_per_night, currency, amenities)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
           ON CONFLICT (id) DO NOTHING`,
          [
            room.id,
            room.roomNumber,
            room.name,
            room.type,
            room.capacity,
            room.pricePerNight,
            room.currency,
            JSON.stringify(room.amenities)
          ]
        );
      }
    }
  }

  public async close(): Promise<void> {
    await this.pool.end();
  }
}
