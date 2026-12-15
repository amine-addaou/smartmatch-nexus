'use client'

// ==============================================================================
// SmartMatch Nexus — Flagship Editorial Navigation Bar
// Role-Aware Navigation • Global Search (Ctrl+K) • Accessible Mobile Drawer
// ==============================================================================

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState, useRef, useEffect, useCallback } from 'react'
import { useTranslation, useLocale, LOCALES, type Locale } from '@/lib/i18n'
import { BrandLogo } from './BrandLogo'
import { useTheme } from './ThemeProvider'
import { GlobalSearchModal } from './GlobalSearchModal'

interface NavItem {
  href: string
  label: string
  isActive: boolean
  badge?: number
}

function NavPill({ href, label, isActive, badge, onClick }: NavItem & { onClick?: () => void }) {
  return (
    <Link
      href={href}
      {...(onClick ? { onClick } : {})}
      aria-current={isActive ? 'page' : undefined}
      style={{
        position: 'relative',
        padding: '6px 10px',
        borderRadius: '9px',
        fontSize: '0.81rem',
        fontWeight: isActive ? 700 : 500,
        color: isActive ? 'var(--accent-warm)' : 'var(--text-secondary)',
        background: isActive ? 'var(--accent-soft)' : 'transparent',
        textDecoration: 'none',
        transition: 'background 0.16s ease, color 0.16s ease',
        display: 'inline-flex',
        alignItems: 'center',
        gap: '5px',
        whiteSpace: 'nowrap',
      }}
    >
      <span>{label}</span>
      {badge !== undefined && badge > 0 && (
        <span
          style={{
            background: '#EF4444',
            color: '#fff',
            borderRadius: '9999px',
            padding: '1px 6px',
            fontSize: '0.62rem',
            fontWeight: 800,
            lineHeight: '1.2',
            minWidth: '16px',
            textAlign: 'center',
          }}
        >
          {badge > 99 ? '99+' : badge}
        </span>
      )}
    </Link>
  )
}

export function Navbar() {
  const { t } = useTranslation()
  const { locale, setLocale } = useLocale()
  const { theme, toggleTheme } = useTheme()
  const pathname = usePathname()

  const [openMenu, setOpenMenu] = useState<'none' | 'lang' | 'notif' | 'user'>('none')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)

  const [currentUser, setCurrentUser] = useState<any>(null)
  const [unreadMessages, setUnreadMessages] = useState<number>(0)
  const [unreadNotifications, setUnreadNotifications] = useState<number>(0)
  const [notificationsList, setNotificationsList] = useState<any[]>([])

  const navControlsRef = useRef<HTMLDivElement>(null)

  const closeAllMenus = useCallback(() => {
    setOpenMenu('none')
    setMobileMenuOpen(false)
  }, [])

  // Close menus on route change
  useEffect(() => {
    closeAllMenus()
  }, [pathname, closeAllMenus])

  // Keyboard shortcuts: Ctrl/Cmd+K for search, Escape to close any open menu
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpenMenu('none')
        setMobileMenuOpen(false)
        setSearchOpen((prev) => !prev)
      } else if (e.key === 'Escape') {
        setOpenMenu('none')
        setMobileMenuOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (navControlsRef.current && !navControlsRef.current.contains(event.target as Node)) {
        setOpenMenu('none')
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Fetch authenticated user & live unread counters safely with AbortController
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller

    fetch('/api/v1/auth/me', { credentials: 'include', signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (signal.aborted) return
        if (data?.success && data.data?.user) {
          setCurrentUser(data.data.user)

          fetch('/api/v1/messages/unread-count', { credentials: 'include', signal })
            .then((r) => (r.ok ? r.json() : null))
            .then((md) => {
              if (!signal.aborted && md?.success) setUnreadMessages(md.count || 0)
            })
            .catch(() => {})

          fetch('/api/v1/notifications?limit=10', { credentials: 'include', signal })
            .then((r) => (r.ok ? r.json() : null))
            .then((nd) => {
              if (!signal.aborted && nd?.success && nd.data) {
                setNotificationsList(nd.data.notifications || [])
                setUnreadNotifications(nd.data.unreadCount || 0)
              }
            })
            .catch(() => {})
        } else {
          setCurrentUser(null)
          setUnreadMessages(0)
          setUnreadNotifications(0)
          setNotificationsList([])
        }
      })
      .catch(() => {
        if (!signal.aborted) setCurrentUser(null)
      })

    const handleUserUpdated = () => {
      fetch('/api/v1/auth/me', { credentials: 'include' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.success && data.data?.user) {
            setCurrentUser(data.data.user)
          }
        })
        .catch(() => {})
    }
    window.addEventListener('nexus-user-updated', handleUserUpdated)

    return () => {
      controller.abort()
      window.removeEventListener('nexus-user-updated', handleUserUpdated)
    }
  }, [pathname])

  // Background polling (60s) + Browser Notification when a new AI Job Radar alert arrives
  useEffect(() => {
    if (!currentUser) return
    let lastNotifId: string | null = notificationsList[0]?.id ?? null

    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {})
    }

    const timer = setInterval(async () => {
      try {
        const r = await fetch('/api/v1/notifications?limit=5', { credentials: 'include' })
        if (!r.ok) return
        const nd = await r.json()
        if (!nd?.success || !nd.data) return

        const list = nd.data.notifications || []
        setNotificationsList(list)
        setUnreadNotifications(nd.data.unreadCount || 0)

        const newest = list[0]
        if (newest && !newest.readAt && newest.id !== lastNotifId) {
          lastNotifId = newest.id
          if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
            new Notification(newest.title || 'SmartMatch Nexus', {
              body: newest.body || 'Nouvelle opportunité détectée pour votre profil.',
              icon: '/brand/smartmatch-nexus-logo.png',
            })
          }
        }
      } catch {
        // Silent background retry
      }
    }, 60_000)

    return () => clearInterval(timer)
  }, [currentUser])

  const currentLocale = LOCALES.find((l) => l.code === locale) || LOCALES[0]!
  const isAuthenticated = Boolean(currentUser)
  const isRecruiter = currentUser?.role === 'recruiter' || currentUser?.role === 'company_admin'
  const isAdmin = currentUser?.role === 'platform_admin'

  const handleLogout = async () => {
    closeAllMenus()
    try {
      await fetch('/api/v1/auth/logout', { method: 'POST', credentials: 'include' })
    } finally {
      window.location.href = '/login'
    }
  }

  const navItems: NavItem[] = isAuthenticated
    ? isRecruiter
      ? [
          { href: '/feed', label: 'Fil', isActive: pathname === '/feed' },
          { href: '/network', label: 'Réseau', isActive: pathname === '/network' },
          {
            href: '/messages',
            label: 'Messages',
            isActive: pathname.startsWith('/messages'),
            badge: unreadMessages,
          },
          { href: '/recruiter', label: 'Recruteur', isActive: pathname === '/recruiter' },
          { href: '/recruiter/candidates', label: 'Talents', isActive: pathname.startsWith('/recruiter/candidates') },
          { href: '/recruiter/pipeline', label: 'Pipeline', isActive: pathname.startsWith('/recruiter/pipeline') },
          ...(isAdmin ? [{ href: '/admin', label: 'Admin', isActive: pathname.startsWith('/admin') }] : []),
        ]
      : [
          { href: '/feed', label: 'Fil', isActive: pathname === '/feed' },
          { href: '/network', label: 'Réseau', isActive: pathname === '/network' },
          {
            href: '/messages',
            label: 'Messages',
            isActive: pathname.startsWith('/messages'),
            badge: unreadMessages,
          },
          { href: '/jobs', label: 'Offres', isActive: pathname === '/jobs' },
          { href: '/candidate', label: 'Mon Espace', isActive: pathname === '/candidate' },
          { href: '/automations', label: 'Veille', isActive: pathname.startsWith('/automations') },
          ...(isAdmin ? [{ href: '/admin', label: 'Admin', isActive: pathname.startsWith('/admin') }] : []),
        ]
    : [
        { href: '/jobs', label: t('nav.jobs') || "Offres d'emploi", isActive: pathname === '/jobs' },
        { href: '/analyze-cv', label: 'Analyser mon CV', isActive: pathname === '/analyze-cv' },
        { href: '/companies', label: 'Entreprises', isActive: pathname.startsWith('/companies') },
        { href: '/candidate', label: t('nav.candidate') || 'Candidat', isActive: pathname.startsWith('/candidate') },
        { href: '/recruiter', label: t('nav.recruiter') || 'Recruteur', isActive: pathname.startsWith('/recruiter') },
      ]

  const toggleDropdown = (name: 'lang' | 'notif' | 'user') => {
    setMobileMenuOpen(false)
    setOpenMenu((prev) => (prev === name ? 'none' : name))
  }

  return (
    <>
      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 100,
          width: '100%',
          maxWidth: '100vw',
          background: 'var(--bg-surface)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          borderBottom: '1px solid var(--border-default)',
          boxShadow: 'var(--shadow-sm)',
        }}
      >
        <div
          style={{
            maxWidth: '1280px',
            width: '100%',
            boxSizing: 'border-box',
            margin: '0 auto',
            height: '64px',
            padding: '0 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
          }}
        >
          {/* Left: Brand Logo */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
            <BrandLogo size={32} showText={true} href="/" onClick={closeAllMenus} />
          </div>

          {/* Center-Left: Compact Global Search Trigger */}
          <button
            type="button"
            onClick={() => {
              closeAllMenus()
              setSearchOpen(true)
            }}
            className="navbar-search-pill"
            aria-label="Ouvrir la recherche globale"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '6px 12px',
              borderRadius: '11px',
              border: '1px solid var(--border-default)',
              background: 'var(--bg-tertiary)',
              color: 'var(--text-muted)',
              fontSize: '0.8rem',
              cursor: 'pointer',
              width: '138px',
              minWidth: '110px',
              flexShrink: 1,
              transition: 'border-color 0.18s ease, box-shadow 0.18s ease',
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ opacity: 0.72, flexShrink: 0 }}>
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <span style={{ flex: 1, textAlign: 'left', fontSize: '0.78rem', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {t('nav.search_placeholder') || 'Rechercher...'}
            </span>
            <kbd
              style={{
                padding: '2px 5px',
                borderRadius: '5px',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-secondary)',
                fontSize: '0.62rem',
                fontWeight: 700,
                fontFamily: 'system-ui, monospace',
                color: 'var(--text-muted)',
                lineHeight: 1,
              }}
            >
              Ctrl K
            </kbd>
          </button>

          {/* Center: Desktop Navigation Pills */}
          <nav
            className="desktop-nav-group navbar-nav-group"
            aria-label="Navigation principale"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '2px',
              background: 'var(--bg-tertiary)',
              border: '1px solid var(--border-subtle)',
              padding: '3px 5px',
              borderRadius: '12px',
            }}
          >
            {navItems.map((item) => (
              <NavPill key={item.href} {...item} />
            ))}
          </nav>

          {/* Right: Controls, User Dropdown & Mobile Menu Toggle */}
          <div ref={navControlsRef} style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
            {/* Notification Bell (Authenticated) */}
            {isAuthenticated && (
              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  onClick={() => toggleDropdown('notif')}
                  aria-label="Notifications"
                  aria-expanded={openMenu === 'notif'}
                  style={iconButtonStyle}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                    <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                  </svg>
                  {unreadNotifications > 0 && (
                    <span
                      style={{
                        position: 'absolute',
                        top: '-4px',
                        right: '-4px',
                        background: '#EF4444',
                        color: '#fff',
                        borderRadius: '9999px',
                        padding: '1px 5px',
                        fontSize: '0.62rem',
                        fontWeight: 800,
                        lineHeight: 1.1,
                        border: '2px solid var(--bg-surface)',
                      }}
                    >
                      {unreadNotifications > 99 ? '99+' : unreadNotifications}
                    </span>
                  )}
                </button>

                {openMenu === 'notif' && (
                  <div
                    role="menu"
                    style={{
                      position: 'absolute',
                      top: 'calc(100% + 8px)',
                      right: 0,
                      width: '320px',
                      maxWidth: 'calc(100vw - 32px)',
                      maxHeight: '400px',
                      overflowY: 'auto',
                      padding: '12px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                      borderRadius: '16px',
                      border: '1px solid var(--border-default)',
                      background: 'var(--bg-elevated)',
                      boxShadow: 'var(--shadow-lg)',
                      zIndex: 260,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '8px' }}>
                      <span style={{ fontSize: '0.84rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                        {t('nav.notifications') || 'Notifications'} ({unreadNotifications})
                      </span>
                      {unreadNotifications > 0 && (
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch('/api/v1/notifications/mark-all-read', { method: 'POST', credentials: 'include' })
                            setUnreadNotifications(0)
                            setNotificationsList((prev) => prev.map((item) => ({ ...item, readAt: new Date().toISOString() })))
                          }}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: 'var(--accent-warm)',
                            fontSize: '0.74rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {t('nav.all_read') || 'Tout marquer lu'}
                        </button>
                      )}
                    </div>

                    {notificationsList.length === 0 ? (
                      <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center', margin: '18px 0' }}>
                        {t('nav.no_notifications') || 'Aucune notification pour le moment.'}
                      </p>
                    ) : (
                      notificationsList.map((n) => (
                        <div
                          key={n.id}
                          style={{
                            padding: '8px 10px',
                            borderRadius: '10px',
                            background: n.readAt ? 'transparent' : 'var(--accent-soft)',
                            border: '1px solid var(--border-subtle)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '3px',
                          }}
                        >
                          <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)' }}>{n.title}</span>
                          <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>{n.body}</span>
                        </div>
                      ))
                    )}

                    <Link
                      href="/notifications"
                      onClick={() => setOpenMenu('none')}
                      style={{
                        textAlign: 'center',
                        paddingTop: '6px',
                        borderTop: '1px solid var(--border-subtle)',
                        fontSize: '0.76rem',
                        fontWeight: 700,
                        color: 'var(--accent-warm)',
                        textDecoration: 'none',
                      }}
                    >
                      Voir toutes les notifications &rarr;
                    </Link>
                  </div>
                )}
              </div>
            )}

            {/* Theme Toggle (SVG Sun / Moon) */}
            <button
              type="button"
              onClick={toggleTheme}
              style={iconButtonStyle}
              title={`Basculer le thème (Actuel : ${theme === 'dark' ? 'Sombre' : 'Clair'})`}
              aria-label="Basculer le mode sombre ou clair"
            >
              {theme === 'dark' ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2" /><path d="M12 20v2" />
                  <path d="m4.93 4.93 1.41 1.41" /><path d="m17.66 17.66 1.41 1.41" />
                  <path d="M2 12h2" /><path d="M20 12h2" />
                  <path d="m6.34 17.66-1.41 1.41" /><path d="m19.07 4.93-1.41 1.41" />
                </svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
                </svg>
              )}
            </button>

            {/* Language Selector Dropdown */}
            <div style={{ position: 'relative' }}>
              <button
                type="button"
                onClick={() => toggleDropdown('lang')}
                aria-label="Sélectionner la langue"
                aria-expanded={openMenu === 'lang'}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  height: '36px',
                  padding: '0 10px',
                  borderRadius: '10px',
                  border: '1px solid var(--border-default)',
                  background: 'var(--bg-tertiary)',
                  color: 'var(--text-primary)',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="10" />
                  <path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" />
                  <path d="M2 12h20" />
                </svg>
                <span style={{ textTransform: 'uppercase', letterSpacing: '0.4px' }}>{currentLocale.code}</span>
              </button>

              {openMenu === 'lang' && (
                <div
                  role="menu"
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 6px)',
                    right: 0,
                    minWidth: '150px',
                    padding: '6px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '2px',
                    borderRadius: '12px',
                    border: '1px solid var(--border-default)',
                    background: 'var(--bg-elevated)',
                    boxShadow: 'var(--shadow-lg)',
                    zIndex: 260,
                  }}
                >
                  {LOCALES.map((l) => (
                    <button
                      key={l.code}
                      type="button"
                      onClick={() => {
                        setLocale(l.code as Locale)
                        setOpenMenu('none')
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        padding: '7px 10px',
                        background: locale === l.code ? 'var(--accent-soft)' : 'transparent',
                        color: locale === l.code ? 'var(--accent-warm)' : 'var(--text-primary)',
                        border: 'none',
                        borderRadius: '8px',
                        fontSize: '0.82rem',
                        fontWeight: locale === l.code ? 700 : 500,
                        cursor: 'pointer',
                        textAlign: 'left',
                        width: '100%',
                      }}
                    >
                      <span>{l.label}</span>
                      {locale === l.code && <span style={{ fontSize: '0.75rem', fontWeight: 800 }}>✓</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Auth Controls (Desktop + Tablet) */}
            {isAuthenticated ? (
              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  onClick={() => toggleDropdown('user')}
                  aria-label="Menu profil utilisateur"
                  aria-expanded={openMenu === 'user'}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '7px',
                    padding: '4px 10px 4px 5px',
                    borderRadius: '999px',
                    background: openMenu === 'user' ? 'var(--accent-soft)' : 'var(--bg-tertiary)',
                    border: '1px solid var(--border-default)',
                    color: 'var(--text-primary)',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <div
                    style={{
                      width: '26px',
                      height: '26px',
                      borderRadius: '50%',
                      background: currentUser.avatarUrl
                        ? `url(${currentUser.avatarUrl}) center/cover`
                        : 'var(--text-primary)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--bg-primary)',
                      fontSize: '0.74rem',
                      fontWeight: 800,
                    }}
                  >
                    {!currentUser.avatarUrl && (currentUser.firstName ? currentUser.firstName.charAt(0).toUpperCase() : 'U')}
                  </div>
                  <span style={{ maxWidth: '88px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {currentUser.firstName || 'Profil'}
                  </span>
                </button>

                {openMenu === 'user' && (
                  <div
                    role="menu"
                    style={{
                      position: 'absolute',
                      top: 'calc(100% + 10px)',
                      right: 0,
                      width: '272px',
                      borderRadius: '18px',
                      border: '1px solid var(--border-default)',
                      background: 'var(--bg-elevated)',
                      boxShadow: '0 20px 48px rgba(0, 0, 0, 0.16)',
                      padding: '12px',
                      zIndex: 260,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                    }}
                  >
                    {/* Rich Identity Header */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '10px', borderRadius: '12px', background: 'var(--bg-tertiary)', marginBottom: '6px' }}>
                      <div
                        style={{
                          width: '40px',
                          height: '40px',
                          borderRadius: '50%',
                          background: currentUser.avatarUrl ? `url(${currentUser.avatarUrl}) center/cover` : 'var(--text-primary)',
                          color: 'var(--bg-primary)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 800,
                          fontSize: '0.92rem',
                          flexShrink: 0,
                        }}
                      >
                        {!currentUser.avatarUrl && (currentUser.firstName ? currentUser.firstName.charAt(0).toUpperCase() : 'U')}
                      </div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: 800, fontSize: '0.9rem', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {currentUser.firstName} {currentUser.lastName || ''}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {currentUser.email}
                        </div>
                        <span style={{ display: 'inline-block', marginTop: '4px', fontSize: '0.64rem', fontWeight: 800, padding: '2px 7px', borderRadius: '999px', background: 'var(--accent-soft)', color: 'var(--accent-warm)', textTransform: 'uppercase' }}>
                          {isRecruiter ? 'Entreprise vérifiée' : isAdmin ? 'Administrateur' : 'Membre vérifié'}
                        </span>
                      </div>
                    </div>

                    <Link href={isRecruiter ? '/recruiter' : '/candidate'} onClick={() => setOpenMenu('none')} style={userDropdownLinkStyle}>
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ opacity: 0.75, flexShrink: 0 }}>
                        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                        <circle cx="12" cy="7" r="4" />
                      </svg>
                      <span>{isRecruiter ? 'Tableau de bord Recruteur' : 'Mon Espace & Profil'}</span>
                    </Link>

                    <Link href="/settings" onClick={() => setOpenMenu('none')} style={userDropdownLinkStyle}>
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ opacity: 0.75, flexShrink: 0 }}>
                        <circle cx="12" cy="12" r="3" />
                        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
                      </svg>
                      <span>Paramètres &amp; Compte</span>
                    </Link>

                    {!isRecruiter && (
                      <Link href="/candidate/cv" onClick={() => setOpenMenu('none')} style={userDropdownLinkStyle}>
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ opacity: 0.75, flexShrink: 0 }}>
                          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                          <polyline points="14 2 14 8 20 8" />
                        </svg>
                        <span>Mon CV &amp; Documents</span>
                      </Link>
                    )}

                    <Link href="/automations" onClick={() => setOpenMenu('none')} style={userDropdownLinkStyle}>
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ opacity: 0.75, flexShrink: 0 }}>
                        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                        <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                      </svg>
                      <span>Veille &amp; Alertes Carrière</span>
                    </Link>

                    <Link href="/career" onClick={() => setOpenMenu('none')} style={userDropdownLinkStyle}>
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ opacity: 0.75, flexShrink: 0 }}>
                        <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
                      </svg>
                      <span>Entretiens &amp; Carrière</span>
                    </Link>

                    <Link href="/security" onClick={() => setOpenMenu('none')} style={userDropdownLinkStyle}>
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ opacity: 0.75, flexShrink: 0 }}>
                        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                      </svg>
                      <span>Confidentialité &amp; Mode Discret</span>
                    </Link>

                    <div style={{ height: '1px', background: 'var(--border-subtle)', margin: '6px 0' }} />

                    <button
                      type="button"
                      onClick={handleLogout}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        padding: '9px 10px',
                        borderRadius: '10px',
                        background: 'transparent',
                        border: 'none',
                        color: '#DC2626',
                        fontSize: '0.84rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        textAlign: 'left',
                        width: '100%',
                      }}
                    >
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0 }}>
                        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                        <polyline points="16 17 21 12 16 7" />
                        <line x1="21" y1="12" x2="9" y2="12" />
                      </svg>
                      <span>Déconnexion</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="hidden-mobile" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Link
                  href="/login"
                  style={{
                    padding: '7px 14px',
                    borderRadius: '10px',
                    background: 'transparent',
                    border: '1px solid var(--border-default)',
                    color: 'var(--text-primary)',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    textDecoration: 'none',
                  }}
                >
                  {t('nav.login') || 'Connexion'}
                </Link>
                <Link
                  href="/register"
                  style={{
                    padding: '7px 16px',
                    borderRadius: '10px',
                    background: 'var(--text-primary)',
                    color: 'var(--bg-primary)',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    textDecoration: 'none',
                    boxShadow: 'var(--shadow-sm)',
                  }}
                >
                  {t('nav.register') || 'Inscription'}
                </Link>
              </div>
            )}

            {/* Mobile Hamburger Toggle (< 1024px) */}
            <button
              type="button"
              className="navbar-mobile-toggle"
              aria-label={mobileMenuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
              aria-expanded={mobileMenuOpen}
              onClick={() => {
                setOpenMenu('none')
                setMobileMenuOpen((prev) => !prev)
              }}
            >
              {mobileMenuOpen ? (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                  <path d="M18 6 6 18" /><path d="m6 6 12 12" />
                </svg>
              ) : (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                  <line x1="4" x2="20" y1="7" y2="7" />
                  <line x1="4" x2="20" y1="12" y2="12" />
                  <line x1="4" x2="20" y1="17" y2="17" />
                </svg>
              )}
            </button>
          </div>
        </div>

        {/* Accessible Mobile & Tablet Navigation Drawer */}
        {mobileMenuOpen && (
          <div
            style={{
              borderTop: '1px solid var(--border-default)',
              background: 'var(--bg-elevated)',
              padding: '16px 20px 22px',
              boxShadow: 'var(--shadow-lg)',
              zIndex: 240,
            }}
          >
            <div style={{ maxWidth: '640px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false)
                  setSearchOpen(true)
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '10px 14px',
                  borderRadius: '11px',
                  border: '1px solid var(--border-default)',
                  background: 'var(--bg-tertiary)',
                  color: 'var(--text-muted)',
                  fontSize: '0.88rem',
                  cursor: 'pointer',
                  marginBottom: '6px',
                }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" />
                </svg>
                <span>Rechercher des offres, membres, entreprises...</span>
              </button>

              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '11px 14px',
                    borderRadius: '10px',
                    background: item.isActive ? 'var(--accent-soft)' : 'transparent',
                    color: item.isActive ? 'var(--accent-warm)' : 'var(--text-primary)',
                    fontWeight: item.isActive ? 700 : 600,
                    fontSize: '0.94rem',
                    textDecoration: 'none',
                  }}
                >
                  <span>{item.label}</span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      style={{
                        background: '#EF4444',
                        color: '#fff',
                        borderRadius: '9999px',
                        padding: '2px 8px',
                        fontSize: '0.72rem',
                        fontWeight: 800,
                      }}
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              ))}

              {!isAuthenticated && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginTop: '10px', paddingTop: '12px', borderTop: '1px solid var(--border-subtle)' }}>
                  <Link
                    href="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    style={{
                      textAlign: 'center',
                      padding: '10px 14px',
                      borderRadius: '10px',
                      border: '1px solid var(--border-default)',
                      color: 'var(--text-primary)',
                      fontWeight: 700,
                      fontSize: '0.88rem',
                      textDecoration: 'none',
                    }}
                  >
                    Connexion
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setMobileMenuOpen(false)}
                    style={{
                      textAlign: 'center',
                      padding: '10px 14px',
                      borderRadius: '10px',
                      background: 'var(--text-primary)',
                      color: 'var(--bg-primary)',
                      fontWeight: 700,
                      fontSize: '0.88rem',
                      textDecoration: 'none',
                    }}
                  >
                    Inscription
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      <GlobalSearchModal isOpen={searchOpen} onClose={() => setSearchOpen(false)} isAuthenticated={isAuthenticated} />
    </>
  )
}

const iconButtonStyle: React.CSSProperties = {
  position: 'relative',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '36px',
  height: '36px',
  borderRadius: '10px',
  border: '1px solid var(--border-default)',
  background: 'var(--bg-tertiary)',
  color: 'var(--text-primary)',
  cursor: 'pointer',
  transition: 'border-color 0.16s ease, background 0.16s ease',
}

const userDropdownLinkStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '10px',
  padding: '9px 10px',
  borderRadius: '10px',
  color: 'var(--text-primary)',
  textDecoration: 'none',
  fontSize: '0.84rem',
  fontWeight: 600,
}
