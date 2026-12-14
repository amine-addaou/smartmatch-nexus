'use client'

import { usePathname } from 'next/navigation'

const PUBLIC_AMBIENT_PREFIXES = [
  '/',
  '/features',
  '/analyze-cv',
  '/security',
  '/login',
  '/register',
  '/jobs',
  '/companies',
  '/about',
  '/privacy',
  '/terms',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/candidate/signup',
  '/candidate/onboarding',
  '/candidates',
  '/settings',
  '/automations',
  '/recruiter/signup',
]

export function AmbientBackground() {
  const pathname = usePathname() || '/'
  const isPublicPage = PUBLIC_AMBIENT_PREFIXES.some((prefix) =>
    prefix === '/' ? pathname === '/' : pathname === prefix || pathname.startsWith(`${prefix}/`)
  )

  if (!isPublicPage) return null

  return (
    <div className="nx-ambient-canvas" aria-hidden="true">
      {/* Slow-drifting warm luxury light orbs */}
      <div className="nx-ambient-orb nx-ambient-orb-1" />
      <div className="nx-ambient-orb nx-ambient-orb-2" />
      <div className="nx-ambient-orb nx-ambient-orb-3" />

      {/* Delicate rotating architectural rings */}
      <div className="nx-ambient-ring nx-ambient-ring-1" />
      <div className="nx-ambient-ring nx-ambient-ring-2" />

      {/* Subtle floating golden dust particles */}
      <span className="nx-ambient-dot nx-dot-1" />
      <span className="nx-ambient-dot nx-dot-2" />
      <span className="nx-ambient-dot nx-dot-3" />
      <span className="nx-ambient-dot nx-dot-4" />
      <span className="nx-ambient-dot nx-dot-5" />
      <span className="nx-ambient-dot nx-dot-6" />
    </div>
  )
}
