'use client'

// ==============================================================================
// SmartMatch Nexus — Unified Brand Logo Component
// Dynamically detects official logo in /brand/smartmatch-nexus-logo.svg or .png
// Preserves exact aspect ratio, no stretching, seamless dark/light adaptation
// ==============================================================================

import { useState } from 'react'
import Link from 'next/link'

interface BrandLogoProps {
  size?: number
  showText?: boolean
  href?: string
  className?: string
  priority?: boolean
  onClick?: () => void
}

export function BrandLogo({
  size = 38,
  showText = true,
  href = '/',
  className = '',
  onClick,
}: BrandLogoProps) {
  // Primary: official smartmatch-nexus-logo.png (or /logo.png), fallback /logo.jpg, then geometric glyph
  const [logoSrc, setLogoSrc] = useState<string>('/brand/smartmatch-nexus-logo.png')
  const [hasError, setHasError] = useState<boolean>(false)

  const handleImageError = () => {
    if (logoSrc === '/brand/smartmatch-nexus-logo.png') {
      setLogoSrc('/logo.png')
    } else if (logoSrc === '/logo.png') {
      setLogoSrc('/logo.jpg')
    } else {
      setHasError(true)
    }
  }

  const content = (
    <div
      className={`brand-logo-container ${className}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '12px',
        textDecoration: 'none',
        cursor: href ? 'pointer' : 'default',
        userSelect: 'none',
      }}
      onClick={onClick}
    >
      <div
        style={{
          width: `${size}px`,
          height: `${size}px`,
          borderRadius: `${Math.round(size * 0.24)}px`,
          position: 'relative',
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#040406',
          border: '1px solid rgba(0, 255, 255, 0.2)',
          boxShadow: '0 0 16px rgba(0, 255, 255, 0.1)',
          flexShrink: 0,
        }}
      >
        {!hasError ? (
          <img
            src={logoSrc}
            alt="SmartMatch Nexus Logo"
            onError={handleImageError}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              padding: '2px',
              display: 'block',
            }}
          />
        ) : (
          // Elegant vector mark if custom image hasn't been uploaded yet
          <svg
            width={Math.round(size * 0.6)}
            height={Math.round(size * 0.6)}
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M12 2L2 7L12 12L22 7L12 2Z"
              stroke="#e5c37b"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M2 17L12 22L22 17"
              stroke="#b45309"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M2 12L12 17L22 12"
              stroke="#e5c37b"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeOpacity="0.7"
            />
          </svg>
        )}
      </div>

      {showText && (
        <span
          style={{
            fontSize: `${Math.max(16, Math.round(size * 0.5))}px`,
            fontWeight: 800,
            letterSpacing: '-0.5px',
            color: 'var(--text-main)',
            lineHeight: 1.1,
            whiteSpace: 'nowrap',
          }}
        >
          SmartMatch{' '}
          <span
            style={{
              fontFamily: "var(--font-serif, 'Instrument Serif', Georgia, serif)",
              fontStyle: 'italic',
              fontWeight: 400,
              fontSize: '1.12em',
              color: 'var(--accent-warm, #b45309)',
            }}
          >
            Nexus
          </span>
        </span>
      )}
    </div>
  )

  if (href) {
    return (
      <Link href={href} style={{ textDecoration: 'none' }}>
        {content}
      </Link>
    )
  }

  return content
}
