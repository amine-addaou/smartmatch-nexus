import fs from 'node:fs'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
let nodemailer
try {
  nodemailer = (await import('../apps/api/node_modules/nodemailer/lib/nodemailer.js')).default || (await import('../apps/api/node_modules/nodemailer/lib/nodemailer.js'))
} catch {
  nodemailer = (await import('nodemailer')).default
}

const envContent = fs.readFileSync('.env', 'utf8')
const user = envContent.match(/SMTP_USER=(.*)/)[1].trim()
const pass = envContent.match(/SMTP_PASS=(.*)/)[1].trim()

const transporter = nodemailer.createTransport({
  host: 'smtp.gmail.com',
  port: 587,
  secure: false,
  auth: { user, pass }
})

async function run() {
  console.log('Connexion SMTP...')
  try {
    const res = await transporter.sendMail({
      from: `"SmartMatch Nexus" <${user}>`,
      to: 'am.123.321aaa@gmail.com',
      subject: 'SmartMatch Nexus — Votre code d\'activation : 492081',
      text: 'Bienvenue sur SmartMatch Nexus. Votre code de confirmation est : 492081',
      html: `
        <div style="font-family: Arial, sans-serif; background-color: #030712; color: #F8FAFC; padding: 32px; border-radius: 12px; max-width: 500px; margin: auto;">
          <h2 style="color: #00FFFF; margin-top: 0;">SmartMatch Nexus</h2>
          <p>Voici votre code de confirmation pour finaliser votre inscription :</p>
          <div style="background-color: #0F172A; border: 2px solid #00FFFF; border-radius: 8px; padding: 18px; text-align: center; margin: 24px 0;">
            <span style="font-size: 28px; font-weight: 800; letter-spacing: 6px; color: #00FFFF; font-family: monospace;">492 081</span>
          </div>
          <p style="font-size: 13px; color: #94A3B8;">Ce code est valable 24 heures. Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.</p>
        </div>
      `
    })
    console.log('ENVOI REUSSI ! MessageID:', res.messageId)
    console.log('Accepted:', res.accepted)
    console.log('Response:', res.response)
  } catch (err) {
    console.error('ERREUR:', err)
  }
}

run()
