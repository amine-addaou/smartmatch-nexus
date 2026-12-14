'use client'

import { useEffect, useRef, useState } from 'react'

export interface RealtimeMessageEvent {
  type: 'message.new' | 'notification.new' | 'automation.run' | 'system.ping'
  data: Record<string, unknown>
  timestamp: string
}

/**
 * Hook client WebSocket (/ws) avec repli automatique SSE + polling léger si le proxy bloque l'upgrade WS.
 */
export function useRealtimeEvents(
  enabled: boolean,
  onEvent: (event: RealtimeMessageEvent) => void
) {
  const [transport, setTransport] = useState<'ws' | 'sse' | 'polling'>('polling')
  const callbackRef = useRef(onEvent)
  callbackRef.current = onEvent

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return

    let disposed = false
    let ws: WebSocket | null = null
    let es: EventSource | null = null

    const startSSE = () => {
      if (disposed) return
      try {
        es = new EventSource('/api/v1/realtime/stream', { withCredentials: true })
        es.onopen = () => {
          if (!disposed) setTransport('sse')
        }
        es.addEventListener('message.new', (ev) => {
          try {
            const parsed = JSON.parse((ev as MessageEvent).data)
            callbackRef.current(parsed)
          } catch {}
        })
        es.addEventListener('notification.new', (ev) => {
          try {
            const parsed = JSON.parse((ev as MessageEvent).data)
            callbackRef.current(parsed)
          } catch {}
        })
        es.onerror = () => {
          es?.close()
          if (!disposed) setTransport('polling')
        }
      } catch {
        setTransport('polling')
      }
    }

    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      // En dev local, le backend Fastify écoute généralement sur le port 4000 ou le même host derrière un proxy
      const apiOrigin = process.env['NEXT_PUBLIC_API_URL']
      const wsUrl = apiOrigin
        ? apiOrigin.replace(/^http/i, 'ws').replace(/\/$/, '') + '/ws'
        : `${protocol}//${window.location.host}/ws`

      ws = new WebSocket(wsUrl)
      ws.onopen = () => {
        if (!disposed) setTransport('ws')
      }
      ws.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(String(ev.data)) as RealtimeMessageEvent
          callbackRef.current(parsed)
        } catch {}
      }
      ws.onerror = () => {
        ws?.close()
        startSSE()
      }
    } catch {
      startSSE()
    }

    return () => {
      disposed = true
      ws?.close()
      es?.close()
    }
  }, [enabled])

  return { transport }
}
