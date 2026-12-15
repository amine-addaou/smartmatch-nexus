import postgres from 'postgres'

const url = process.env['DATABASE_URL_UNPOOLED'] || process.env['DATABASE_URL']
if (!url) {
  console.log('[init-extensions] DATABASE_URL not set, skipping.')
  process.exit(0)
}

const sql = postgres(url, { max: 1, ssl: url.includes('localhost') ? false : 'require' })
try {
  await sql.unsafe(`
    CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
    CREATE EXTENSION IF NOT EXISTS "pgcrypto";
    CREATE EXTENSION IF NOT EXISTS "vector";
    CREATE EXTENSION IF NOT EXISTS "pg_trgm";
    CREATE EXTENSION IF NOT EXISTS "unaccent";
  `)
  console.log('[init-extensions] PostgreSQL extensions ready.')
} catch (err) {
  console.error('[init-extensions] Warning:', err?.message || err)
} finally {
  await sql.end()
}
