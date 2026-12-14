// ==============================================================================
// SmartMatch Nexus — Service d'intégration WhatsApp Cloud API
// Notifications transactionnelles avec templates Meta pré-approuvés
// ==============================================================================

import { logger } from '../lib/logger.js'

const waLogger = logger.child({ module: 'whatsapp-service' })

const WHATSAPP_TOKEN = process.env['WHATSAPP_TOKEN']
const WHATSAPP_PHONE_NUMBER_ID = process.env['WHATSAPP_PHONE_NUMBER_ID']

export async function sendWhatsAppAlert(toPhoneNumber: string, bodyText: string): Promise<boolean> {
  if (!WHATSAPP_TOKEN || !WHATSAPP_PHONE_NUMBER_ID) {
    waLogger.info(
      { toPhoneNumber, textPreview: bodyText.slice(0, 100) },
      '[DEV WHATSAPP] Notification simulée'
    )
    return true
  }

  try {
    const url = `https://graph.facebook.com/v20.0/${WHATSAPP_PHONE_NUMBER_ID}/messages`
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${WHATSAPP_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: toPhoneNumber,
        type: 'text',
        text: { body: bodyText },
      }),
    })

    if (!res.ok) {
      const err = await res.text()
      waLogger.error({ err, toPhoneNumber }, 'Erreur WhatsApp Cloud API')
      return false
    }

    waLogger.info({ toPhoneNumber }, 'Notification WhatsApp envoyée')
    return true
  } catch (err: any) {
    waLogger.error({ err: err.message, toPhoneNumber }, 'Échec lors de l\'envoi WhatsApp')
    return false
  }
}
