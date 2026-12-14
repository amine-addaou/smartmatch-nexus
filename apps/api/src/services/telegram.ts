// ==============================================================================
// SmartMatch Nexus — Service d'intégration Telegram (Bot & Mini App)
// Envoi d'alertes en temps réel pour nouveaux matches et demandes de contact
// ==============================================================================

import { logger } from '../lib/logger.js'

const tgLogger = logger.child({ module: 'telegram-service' })

const TELEGRAM_BOT_TOKEN = process.env['TELEGRAM_BOT_TOKEN']

export async function sendTelegramMessage(telegramId: string, text: string): Promise<boolean> {
  if (!TELEGRAM_BOT_TOKEN) {
    tgLogger.info({ telegramId, textPreview: text.slice(0, 100) }, '[DEV TELEGRAM] Notification simulée')
    return true
  }

  try {
    const url = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: telegramId,
        text,
        parse_mode: 'HTML',
      }),
    })

    if (!res.ok) {
      const errText = await res.text()
      tgLogger.error({ errText, telegramId }, 'Erreur API Telegram')
      return false
    }

    tgLogger.info({ telegramId }, 'Message Telegram délivré avec succès')
    return true
  } catch (err: any) {
    tgLogger.error({ err: err.message, telegramId }, 'Échec lors de l\'envoi Telegram')
    return false
  }
}
