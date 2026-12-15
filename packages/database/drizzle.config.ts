import { defineConfig } from 'drizzle-kit'
import { config } from 'dotenv'

config({ path: '../../.env' })

const connectionString = process.env['DATABASE_URL_UNPOOLED'] || process.env['DATABASE_URL']

if (!connectionString) {
  throw new Error(
    'DATABASE_URL est requis. Copiez .env.example en .env et configurez votre base de données.'
  )
}

export default defineConfig({
  schema: './src/schema/index.ts',
  out: './migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url: connectionString,
  },
  verbose: true,
  strict: true,
})
