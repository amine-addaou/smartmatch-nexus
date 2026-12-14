// ==============================================================================
// SmartMatch Nexus — PWA Service Worker (v1.0.0)
// Features: Stale-While-Revalidate caching, offline fallback, push notifications
// ==============================================================================

const CACHE_NAME = 'smn-cache-v1'
const OFFLINE_URL = '/offline.html'

// Assets to precache on install
const PRECACHE_ASSETS = [
  '/',
  '/manifest.json',
  '/logo.png',
  '/offline.html',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      // Precache critical assets
      return cache.addAll(PRECACHE_ASSETS).catch((err) => {
        console.warn('[SW] Precache asset fetch failure:', err)
      })
    })
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((name) => {
          if (name !== CACHE_NAME) {
            console.log('[SW] Clearing old cache:', name)
            return caches.delete(name)
          }
        })
      )
    })
  )
  self.clients.claim()
})

// Fetch strategy
self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)

  // Don't intercept API requests or non-GET requests
  if (request.method !== 'GET' || url.pathname.startsWith('/api/')) {
    return
  }

  // Handle navigation requests (HTML pages)
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(CACHE_NAME)
        const cachedResponse = await cache.match(request)
        if (cachedResponse) return cachedResponse
        // Fallback to offline page or cached root
        const offlinePage = await cache.match('/offline.html')
        return offlinePage || cache.match('/') || new Response('Offline', { status: 503, statusText: 'Offline' })
      })
    )
    return
  }

  // Static assets (CSS, JS, Fonts, Images) -> Stale While Revalidate
  if (
    request.destination === 'style' ||
    request.destination === 'script' ||
    request.destination === 'image' ||
    request.destination === 'font'
  ) {
    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        const fetchPromise = fetch(request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseClone = networkResponse.clone()
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(request, responseClone)
            })
          }
          return networkResponse
        }).catch(() => cachedResponse)

        return cachedResponse || fetchPromise
      })
    )
    return
  }

  // Default network fetch
  event.respondWith(fetch(request).catch(() => caches.match(request)))
})

// Web Push Notification handler
self.addEventListener('push', (event) => {
  let data = { title: 'SmartMatch Nexus', body: 'Nouvelle notification disponible.' }
  if (event.data) {
    try {
      data = event.data.json()
    } catch {
      data = { title: 'SmartMatch Nexus', body: event.data.text() }
    }
  }

  const options = {
    body: data.body,
    icon: '/logo.png',
    badge: '/logo.png',
    vibrate: [100, 50, 100],
    data: {
      url: data.url || '/',
    },
    actions: [
      { action: 'open', title: 'Voir le match' },
      { action: 'close', title: 'Fermer' },
    ],
  }

  event.waitUntil(self.registration.showNotification(data.title, options))
})

// Notification click event
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  if (event.action === 'close') return

  const targetUrl = event.notification.data?.url || '/'
  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then((clientList) => {
      for (const client of clientList) {
        if (client.url === targetUrl && 'focus' in client) {
          return client.focus()
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl)
      }
    })
  )
})
