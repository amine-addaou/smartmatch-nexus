'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'

interface SocialProfileHeaderProps {
  currentSection: 'feed' | 'network' | 'messages'
}

const SECTION_TABS = [
  {
    id: 'feed' as const,
    href: '/feed',
    label: 'Fil d’actualité',
    hint: 'Publications & partages',
  },
  {
    id: 'network' as const,
    href: '/network',
    label: 'Mon Réseau',
    hint: 'Connexions, suivi & invitations',
  },
  {
    id: 'messages' as const,
    href: '/messages',
    label: 'Messagerie',
    hint: 'Conversations privées',
  },
]

export function SocialProfileHeader({ currentSection }: SocialProfileHeaderProps) {
  const [user, setUser] = useState<any>(null)
  const [profile, setProfile] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const res = await fetch('/api/v1/auth/me', { credentials: 'include' })
        if (!res.ok) return
        const data = await res.json()
        const u = data.data?.user
        if (!u || !active) return
        setUser(u)

        if (u.role === 'candidate') {
          const pRes = await fetch('/api/v1/candidates/me/profile', { credentials: 'include' }).catch(() => null)
          if (pRes?.ok && active) {
            const pData = await pRes.json()
            if (pData.success && pData.data) {
              setProfile(pData.data.profile || pData.data)
              if (pData.data.user) setUser(pData.data.user)
            }
          }
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => {
      active = false
    }
  }, [])

  if (loading && !user) {
    return (
      <div
        style={{
          width: '100%',
          maxWidth: '1120px',
          margin: '0 auto 22px',
          padding: '16px 22px',
          borderRadius: '20px',
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-default)',
          height: '72px',
        }}
      />
    )
  }

  const fullName = `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || 'Membre SmartMatch'
  const initials = fullName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
  const headline = profile?.headline || (user?.role === 'candidate' ? 'Profil vérifié' : 'Recruteur vérifié')
  const city = [profile?.currentCity, profile?.currentCountry].filter(Boolean).join(', ')
  const avatarUrl = user?.avatarUrl || profile?.avatarUrl

  return (
    <div
      style={{
        width: '100%',
        maxWidth: '1120px',
        margin: '0 auto 24px',
        padding: '16px 22px',
        borderRadius: '22px',
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-default)',
        boxShadow: 'var(--shadow-sm)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '18px',
        flexWrap: 'wrap',
      }}
    >
      {/* Identity */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '14px', minWidth: '220px' }}>
        <Link
          href={user?.role === 'candidate' ? '/candidate' : '/recruiter'}
          style={{
            width: '46px',
            height: '46px',
            borderRadius: '50%',
            background: 'var(--text-primary)',
            color: 'var(--bg-primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: 800,
            fontSize: '0.95rem',
            textDecoration: 'none',
            overflow: 'hidden',
            flexShrink: 0,
          }}
        >
          {avatarUrl ? (
            <img src={avatarUrl} alt={fullName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          ) : (
            initials
          )}
        </Link>
        <div>
          <div style={{ fontWeight: 800, fontSize: '0.96rem', color: 'var(--text-primary)' }}>{fullName}</div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
            {headline}
            {city ? ` · ${city}` : ''}
          </div>
        </div>
      </div>

      {/* Clear 3-Space Social Switcher (Feed vs Network vs Private Messages) */}
      <nav aria-label="Espaces sociaux" style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
        {SECTION_TABS.map((tab) => {
          const active = currentSection === tab.id
          return (
            <Link
              key={tab.id}
              href={tab.href}
              style={{
                padding: '8px 14px',
                borderRadius: '12px',
                background: active ? 'var(--text-primary)' : 'var(--bg-tertiary)',
                color: active ? 'var(--bg-primary)' : 'var(--text-primary)',
                border: active ? '1px solid var(--text-primary)' : '1px solid var(--border-subtle)',
                textDecoration: 'none',
                display: 'flex',
                flexDirection: 'column',
                lineHeight: 1.2,
              }}
            >
              <span style={{ fontSize: '0.82rem', fontWeight: 700 }}>{tab.label}</span>
              <span style={{ fontSize: '0.68rem', opacity: active ? 0.78 : 0.65 }}>{tab.hint}</span>
            </Link>
          )
        })}

        <Link
          href="/settings"
          style={{
            padding: '10px 14px',
            borderRadius: '12px',
            border: '1px solid var(--border-default)',
            background: 'transparent',
            color: 'var(--text-secondary)',
            fontSize: '0.8rem',
            fontWeight: 700,
            textDecoration: 'none',
          }}
        >
          Paramètres
        </Link>
      </nav>
    </div>
  )
}
