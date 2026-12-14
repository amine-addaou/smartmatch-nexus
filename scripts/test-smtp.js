// ==============================================================================
// SmartMatch Nexus — Script de test SMTP direct
// Exécution : node scripts/test-smtp.js
// ==============================================================================

import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

// Parse .env manually
try {
  const envContent = fs.readFileSync(path.resolve('.env'), 'utf8')
  for (const line of envContent.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eqIdx = trimmed.indexOf('=')
    if (eqIdx > 0) {
      const key = trimmed.slice(0, eqIdx).trim()
      let val = trimmed.slice(eqIdx + 1).trim()
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1)
      }
      process.env[key] = val
    }
  }
} catch (e) {
  console.warn('Lecture .env:', e.message)
}

let nodemailer
try {
  nodemailer = (await import('../apps/api/node_modules/nodemailer/lib/nodemailer.js')).default || (await import('../apps/api/node_modules/nodemailer/lib/nodemailer.js'))
} catch {
  nodemailer = require('../apps/api/node_modules/nodemailer')
}

async function main() {
  console.log('📡 Test de la passerelle SMTP SmartMatch Nexus...\n')

  const host = process.env.SMTP_HOST || 'smtp.gmail.com'
  const port = Number(process.env.SMTP_PORT || 587)
  const secure = process.env.SMTP_SECURE === 'true' || port === 465
  const user = process.env.SMTP_USER || 'aminesahy@gmail.com'
  const pass = process.env.SMTP_PASS

  console.log(`- Serveur SMTP : ${host}:${port}`)
  console.log(`- Sécurisé (SSL/TLS) : ${secure}`)
  console.log(`- Expéditeur (Utilisateur) : ${user}`)
  console.log(`- Mot de passe configuré : ${pass ? 'OUI (' + pass.length + ' caractères)' : 'NON (MANQUANT !)'}\n`)

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
    tls: {
      rejectUnauthorized: false,
    },
  })

  try {
    console.log('⏳ Vérification de la connexion au serveur Gmail...')
    await transporter.verify()
    console.log('✅ Connexion SMTP validée avec succès par Google !\n')

    console.log(`⏳ Envoi d'un email de test vers ${user}...`)
    const info = await transporter.sendMail({
      from: `"SmartMatch Nexus" <${user}>`,
      to: user,
      subject: 'SmartMatch Nexus — Passerelle SMTP Gmail Activée avec Succès !',
      text: 'Félicitations ! Votre passerelle SMTP Gmail pour SmartMatch Nexus fonctionne parfaitement.',
      html: `
        <div style="font-family: Arial, sans-serif; background-color: #07090E; color: #E2E8F0; padding: 32px; border-radius: 16px; border: 1px solid #1E293B;">
          <h2 style="color: #00FFFF; margin-top: 0;">SmartMatch Nexus — Passerelle Email Active ⚡</h2>
          <p>Bonjour,</p>
          <p>Votre mot de passe d'application Google pour <strong>${user}</strong> a été validé et connecté avec succès.</p>
          <p>Désormais :</p>
          <ul>
            <li>Les emails de confirmation d'inscription sont expédiés en temps réel.</li>
            <li>Les notifications et liens de réinitialisation de mot de passe sont opérationnels.</li>
            <li>Le workflow de vérification et d'onboarding fonctionne de bout en bout.</li>
          </ul>
          <hr style="border: 0; border-top: 1px solid #1E293B; margin: 24px 0;" />
          <p style="color: #94A3B8; font-size: 12px; margin: 0;">
            Plateforme SmartMatch Nexus • Souveraineté des données • Recrutement Autonome Zero-Search
          </p>
        </div>
      `,
    })

    console.log(`🎉 EMAIL EXPÉDIÉ AVEC SUCCÈS !`)
    console.log(`- ID Message : ${info.messageId}`)
    console.log(`📬 Allez vérifier votre boîte de réception sur https://mail.google.com/ !`)
  } catch (err) {
    console.error('\n❌ Échec de connexion ou d\'envoi SMTP :')
    console.error(err.message)
  }
}

main()
