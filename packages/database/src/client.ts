import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import * as schema from './schema/index'

export type DatabaseConfig = {
  url?: string
  poolMin?: number
  poolMax?: number
  ssl?: boolean
}

let _db: ReturnType<typeof createDb> | null = null

function createDb(config: DatabaseConfig) {
  const url = config.url || process.env['DATABASE_URL'] || 'postgresql://smartmatch:CHANGE_ME_DB_PASSWORD@localhost:5432/smartmatch_nexus'
  const isLocal = url.includes('localhost') || url.includes('127.0.0.1')
  const needsSsl =
    config.ssl ??
    (process.env['DATABASE_SSL']
      ? process.env['DATABASE_SSL'] === 'true'
      : !isLocal || url.includes('sslmode=require') || url.includes('neon.tech'))
  const isPooled = url.includes('-pooler') || url.includes('pgbouncer=true')
  const isServerless = Boolean(process.env['VERCEL'])

  const sql = postgres(url, {
    max: config.poolMax ?? (isServerless ? 5 : 10),
    idle_timeout: isServerless ? 20 : undefined,
    connect_timeout: 15,
    prepare: isPooled ? false : true,
    ssl: needsSsl ? 'require' : false,
    transform: {
      undefined: null,
    },
    onnotice: () => {},  // Supprimer les notices PostgreSQL en prod
  })

  return drizzle(sql, { schema, logger: process.env['NODE_ENV'] === 'development' })
}

export function getDatabase(config?: DatabaseConfig) {
  if (!_db) {
    const url = config?.url ?? process.env['DATABASE_URL'] ?? 'postgresql://smartmatch:CHANGE_ME_DB_PASSWORD@localhost:5432/smartmatch_nexus'
    const isLocal = url.includes('localhost') || url.includes('127.0.0.1')
    const defaultSsl = process.env['DATABASE_SSL']
      ? process.env['DATABASE_SSL'] === 'true'
      : !isLocal || url.includes('sslmode=require') || url.includes('neon.tech')
    _db = createDb({
      url,
      poolMin: config?.poolMin ?? Number(process.env['DATABASE_POOL_MIN'] ?? 2),
      poolMax: config?.poolMax ?? Number(process.env['DATABASE_POOL_MAX'] ?? (process.env['VERCEL'] ? 5 : 10)),
      ssl: config?.ssl ?? defaultSsl,
    })
  }
  return _db
}

export type Database = ReturnType<typeof getDatabase>

export { schema }
export * from './schema/index'
