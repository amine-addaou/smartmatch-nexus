// Check environment script (cross-platform)
import fs from 'node:fs'
import path from 'node:path'

try {
  const envPath = path.resolve('.env')
  const envExamplePath = path.resolve('.env.example')
  if (!fs.existsSync(envPath) && fs.existsSync(envExamplePath)) {
    fs.copyFileSync(envExamplePath, envPath)
    console.log('✓ Fichier .env créé automatiquement à partir de .env.example')
  }
} catch (e) {
  // Ignorer en cas d'impossibilité
}
process.exit(0)
