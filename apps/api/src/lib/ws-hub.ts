// ==============================================================================
// SmartMatch Nexus — Hub Temps Réel (WebSocket RFC-6455 & SSE)
// Authentification stricte via cookie HttpOnly de session + canaux isolés par utilisateur.
// ==============================================================================

import { createHash } from 'crypto'
import type { FastifyInstance, FastifyReply } from 'fastify'
import type { Duplex } from 'stream'
import { getDatabase, sessions } from '@smartmatch/database'
import { hashToken } from '@smartmatch/security'
import { eq, and, gt, isNull } from 'drizzle-orm'
import { logger } from './logger.js'

const wsLogger = logger.child({ module: 'realtime-hub' })
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'

export interface RealtimeEventPayload {
  type: 'message.new' | 'notification.new' | 'automation.run' | 'system.ping'
  data: Record<string, unknown>
  timestamp: string
}

const wsClientsByUser = new Map<string, Set<Duplex>>()
const sseClientsByUser = new Map<string, Set<FastifyReply>>()

function parseCookieHeader(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {}
  if (!cookieHeader) return out
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=')
    if (idx === -1) continue
    const key = part.slice(0, idx).trim()
    const val = decodeURIComponent(part.slice(idx + 1).trim())
    if (key) out[key] = val
  }
  return out
}

function unsignCookieValue(raw: string): string {
  // Fastify signed cookie format: "<value>.<hmac>"
  const dotIdx = raw.lastIndexOf('.')
  if (dotIdx > 0) {
    return raw.slice(0, dotIdx)
  }
  return raw
}

async function resolveSessionUserId(cookieHeader?: string): Promise<string | null> {
  const cookies = parseCookieHeader(cookieHeader)
  const rawToken = cookies['sessionId'] ?? cookies['smartmatch_session']
  if (!rawToken) return null

  const sessionToken = unsignCookieValue(rawToken)
  if (!sessionToken || sessionToken.length < 16) return null

  try {
    const db = getDatabase()
    const tokenHash = hashToken(sessionToken)
    const [sess] = await db
      .select({ userId: sessions.userId })
      .from(sessions)
      .where(
        and(
          eq(sessions.token, tokenHash),
          gt(sessions.expiresAt, new Date()),
          isNull(sessions.revokedAt)
        )
      )
      .limit(1)
    return sess?.userId ?? null
  } catch {
    return null
  }
}

function encodeWsTextFrame(text: string): Buffer {
  const payload = Buffer.from(text, 'utf8')
  const len = payload.length
  if (len < 126) {
    return Buffer.concat([Buffer.from([0x81, len]), payload])
  }
  if (len < 65536) {
    const header = Buffer.alloc(4)
    header[0] = 0x81
    header[1] = 126
    header.writeUInt16BE(len, 2)
    return Buffer.concat([header, payload])
  }
  const header = Buffer.alloc(10)
  header[0] = 0x81
  header[1] = 127
  header.writeBigUInt64BE(BigInt(len), 2)
  return Buffer.concat([header, payload])
}

/**
 * Diffuse un événement temps réel vers les sockets WebSocket & flux SSE de l'utilisateur cible.
 */
export function publishRealtimeEvent(
  userId: string,
  type: RealtimeEventPayload['type'],
  data: Record<string, unknown>
): void {
  const payload: RealtimeEventPayload = {
    type,
    data,
    timestamp: new Date().toISOString(),
  }
  const serialized = JSON.stringify(payload)

  const wsSet = wsClientsByUser.get(userId)
  if (wsSet && wsSet.size > 0) {
    const frame = encodeWsTextFrame(serialized)
    for (const socket of wsSet) {
      if (socket.destroyed || !socket.writable) {
        wsSet.delete(socket)
        continue
      }
      try {
        socket.write(frame)
      } catch {
        wsSet.delete(socket)
      }
    }
  }

  const sseSet = sseClientsByUser.get(userId)
  if (sseSet && sseSet.size > 0) {
    const sseMsg = `event: ${type}\ndata: ${serialized}\n\n`
    for (const rep of sseSet) {
      if (rep.raw.writableEnded || rep.raw.destroyed) {
        sseSet.delete(rep)
        continue
      }
      try {
        rep.raw.write(sseMsg)
      } catch {
        sseSet.delete(rep)
      }
    }
  }
}

export function getRealtimeStats() {
  let wsCount = 0
  let sseCount = 0
  wsClientsByUser.forEach((s) => (wsCount += s.size))
  sseClientsByUser.forEach((s) => (sseCount += s.size))
  return { wsConnections: wsCount, sseConnections: sseCount, activeUsers: new Set([...wsClientsByUser.keys(), ...sseClientsByUser.keys()]).size }
}

export async function registerRealtimeHub(app: FastifyInstance): Promise<void> {
  // 1. Endpoint SSE authentifié en secours / proxy friendly
  app.get('/api/v1/realtime/stream', async (request, reply) => {
    const userId = await resolveSessionUserId(request.headers.cookie)
    if (!userId) {
      return reply.status(401).send({ success: false, error: { code: 'UNAUTHORIZED', message: 'Authentification requise' } })
    }

    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    })
    reply.raw.write(`event: system.ping\ndata: ${JSON.stringify({ connected: true })}\n\n`)

    if (!sseClientsByUser.has(userId)) sseClientsByUser.set(userId, new Set())
    sseClientsByUser.get(userId)!.add(reply)

    const keepAlive = setInterval(() => {
      if (!reply.raw.writableEnded) {
        reply.raw.write(': keepalive\n\n')
      }
    }, 25000)

    request.raw.on('close', () => {
      clearInterval(keepAlive)
      sseClientsByUser.get(userId)?.delete(reply)
    })

    return reply
  })

  // 2. Serveur WebSocket RFC-6455 sur /ws (authentifié par session cookie HttpOnly)
  app.server.on('upgrade', async (req, socket, _head) => {
    const urlPath = (req.url || '').split('?')[0]
    if (urlPath !== '/ws' && urlPath !== '/api/v1/ws') {
      return
    }

    const userId = await resolveSessionUserId(req.headers.cookie)
    const wsKey = req.headers['sec-websocket-key']

    if (!userId || !wsKey || typeof wsKey !== 'string') {
      socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n')
      socket.destroy()
      return
    }

    const acceptKey = createHash('sha1').update(`${wsKey}${WS_GUID}`).digest('base64')
    socket.write(
      [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Accept: ${acceptKey}`,
        '\r\n',
      ].join('\r\n')
    )

    if (!wsClientsByUser.has(userId)) {
      wsClientsByUser.set(userId, new Set())
    }
    wsClientsByUser.get(userId)!.add(socket)
    wsLogger.debug({ userId }, 'Connexion WebSocket authentifiée établie')

    socket.write(
      encodeWsTextFrame(
        JSON.stringify({ type: 'system.ping', data: { connected: true, userId }, timestamp: new Date().toISOString() })
      )
    )

    socket.on('close', () => {
      wsClientsByUser.get(userId)?.delete(socket)
    })
    socket.on('error', () => {
      wsClientsByUser.get(userId)?.delete(socket)
    })
  })
}
