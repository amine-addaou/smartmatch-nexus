'use client'

// ==============================================================================
// SmartMatch Nexus — PWA Service Worker Registration & Installation Prompt
// ==============================================================================

import { useEffect, useState } from 'react'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function PwaRegister() {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [showBanner, setShowBanner] = useState(false)
  const [isOffline, setIsOffline] = useState(false)

  useEffect(() => {
    // 1. Service Worker registration
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      window.addEventListener('load', () => {
        navigator.serviceWorker
          .register('/sw.js')
          .then((registration) => {
            console.log('[PWA] Service Worker registered with scope:', registration.scope)
          })
          .catch((error) => {
            console.error('[PWA] Service Worker registration failed:', error)
          })
      })
    }

    // 2. Offline / Online event listeners
    const handleOnline = () => setIsOffline(false)
    const handleOffline = () => setIsOffline(true)

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    setIsOffline(!navigator.onLine)

    // 3. BeforeInstallPrompt handling
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault()
      setInstallPrompt(e as BeforeInstallPromptEvent)
      // Check if user dismissed it recently
      const dismissed = localStorage.getItem('smn_pwa_dismissed')
      if (!dismissed) {
        setShowBanner(true)
      }
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstall)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall)
    }
  }, [])

  const handleInstallClick = async () => {
    if (!installPrompt) return
    await installPrompt.prompt()
    const { outcome } = await installPrompt.userChoice
    if (outcome === 'accepted') {
      console.log('[PWA] User accepted installation prompt')
    }
    setInstallPrompt(null)
    setShowBanner(false)
  }

  const handleDismiss = () => {
    setShowBanner(false)
    localStorage.setItem('smn_pwa_dismissed', 'true')
  }

  return (
    <>
      {/* Offline Toast */}
      {isOffline && (
        <div
          style={{
            position: 'fixed',
            bottom: '20px',
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'rgba(239, 68, 68, 0.95)',
            color: '#fff',
            padding: '10px 20px',
            borderRadius: '12px',
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.4)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            fontSize: '0.9rem',
            fontWeight: 600,
            backdropFilter: 'blur(8px)',
          }}
        >
          <span>⚠️</span>
          <span>Connexion perdue. SmartMatch Nexus fonctionne en mode hors-ligne.</span>
        </div>
      )}

      {/* Install App Floating Banner */}
      {showBanner && installPrompt && (
        <div
          className="glass-panel"
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            maxWidth: '360px',
            padding: '16px 20px',
            zIndex: 9990,
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            boxShadow: '0 12px 36px rgba(0, 0, 0, 0.5)',
            border: '1px solid var(--accent-primary)',
            animation: 'fadeIn 0.3s ease-out',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                background: 'var(--accent-gradient)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: '800',
                color: '#fff',
                fontSize: '18px',
                flexShrink: 0,
              }}
            >
              N
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-main)' }}>
                Installer SmartMatch Nexus
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                Accès instantané et notifications depuis votre bureau ou smartphone
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
            <button
              onClick={handleDismiss}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--text-muted)',
                fontSize: '0.85rem',
                cursor: 'pointer',
                padding: '6px 12px',
              }}
            >
              Plus tard
            </button>
            <button
              onClick={handleInstallClick}
              className="btn btn-primary"
              style={{ padding: '6px 16px', fontSize: '0.85rem' }}
            >
              Installer
            </button>
          </div>
        </div>
      )}
    </>
  )
}
