import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

const isServerless = Boolean(process.env['VERCEL'] || process.env['AWS_LAMBDA_FUNCTION_NAME']);

export function isDatabaseConfigured(): boolean {
  const connectionString =
    process.env['DATABASE_URL'] ||
    process.env['POSTGRES_URL'] ||
    process.env['POSTGRES_PRISMA_URL'];
  if (connectionString && connectionString.trim().length > 0) {
    return true;
  }
  return Boolean(
    process.env['SQL_HOST'] &&
      process.env['SQL_USER'] &&
      process.env['SQL_DB_NAME'],
  );
}

function buildSslOption(connectionString?: string): PoolConfig['ssl'] {
  const flag = (process.env['SQL_SSL'] ?? '').trim().toLowerCase();
  if (flag === 'false' || flag === '0' || flag === 'disable') return false;
  if (flag === 'true' || flag === '1' || flag === 'require') {
    return { rejectUnauthorized: false };
  }

  if (connectionString) {
    try {
      const parsed = new URL(connectionString);
      const sslMode = parsed.searchParams.get('sslmode')?.toLowerCase();
      if (sslMode === 'disable') return false;
      if (sslMode && sslMode !== 'disable') {
        return { rejectUnauthorized: false };
      }
      const host = parsed.hostname.toLowerCase();
      if (host === 'localhost' || host === '127.0.0.1' || host.endsWith('.internal')) {
        return false;
      }
      // Hosted cloud PostgreSQL URLs used from serverless environments typically require TLS.
      return { rejectUnauthorized: false };
    } catch {
      return undefined;
    }
  }

  // Discrete SQL_HOST configuration defaults to plain TCP (e.g. Cloud SQL Auth Proxy / local socket).
  return false;
}

function buildPoolConfig(): PoolConfig {
  const connectionString =
    process.env['DATABASE_URL'] ||
    process.env['POSTGRES_URL'] ||
    process.env['POSTGRES_PRISMA_URL'];

  const common: PoolConfig = {
    max: isServerless ? 3 : 10,
    idleTimeoutMillis: isServerless ? 10000 : 30000,
    connectionTimeoutMillis: isServerless ? 8000 : 15000,
  };

  if (connectionString && connectionString.trim().length > 0) {
    return {
      ...common,
      connectionString: connectionString.trim(),
      ssl: buildSslOption(connectionString.trim()),
    };
  }

  const rawPort = Number(process.env['SQL_PORT'] ?? '5432');
  return {
    ...common,
    host: process.env['SQL_HOST'],
    port: Number.isInteger(rawPort) && rawPort > 0 && rawPort <= 65535 ? rawPort : 5432,
    user: process.env['SQL_USER'],
    password: process.env['SQL_PASSWORD'],
    database: process.env['SQL_DB_NAME'],
    ssl: buildSslOption(),
  };
}

export const createPool = () => {
  if (!global._postgresPool) {
    if (!isDatabaseConfigured()) {
      console.error(
        'Database configuration missing: set DATABASE_URL (or POSTGRES_URL) or SQL_HOST/SQL_USER/SQL_PASSWORD/SQL_DB_NAME.',
      );
    }
    global._postgresPool = new Pool(buildPoolConfig());

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

export const pool = createPool();
export const db = drizzle(pool, { schema });
