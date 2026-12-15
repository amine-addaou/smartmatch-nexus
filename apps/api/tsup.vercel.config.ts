import { defineConfig } from 'tsup'

export default defineConfig({
  entry: { 'vercel-handler': 'src/vercel-handler.ts' },
  format: ['esm'],
  outDir: 'dist',
  splitting: false,
  target: 'es2022',
  platform: 'node',
})
