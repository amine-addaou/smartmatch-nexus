import React from 'react'
import { StatusBadge, type BadgeTone } from './StatusBadge'

export function SectionHeader({
  badge,
  badgeTone = 'cyan',
  title,
  subtitle,
  align = 'left',
  rightAction,
}: {
  badge?: string
  badgeTone?: BadgeTone
  title: React.ReactNode
  subtitle?: string
  align?: 'left' | 'center'
  rightAction?: React.ReactNode
}) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: align === 'center' ? 'column' : 'row',
        justifyContent: align === 'center' ? 'center' : 'space-between',
        alignItems: align === 'center' ? 'center' : 'flex-end',
        textAlign: align,
        gap: '18px',
        flexWrap: 'wrap',
        marginBottom: '32px',
      }}
    >
      <div style={{ maxWidth: align === 'center' ? '720px' : '760px' }}>
        {badge && (
          <div style={{ marginBottom: '12px' }}>
            <StatusBadge tone={badgeTone}>{badge}</StatusBadge>
          </div>
        )}
        <h1
          style={{
            margin: 0,
            fontSize: 'clamp(1.85rem, 3.3vw, 2.75rem)',
            fontWeight: 800,
            letterSpacing: '-0.035em',
            lineHeight: 1.08,
            color: 'var(--text-primary)',
          }}
        >
          {title}
        </h1>
        {subtitle && (
          <p
            style={{
              margin: '12px 0 0',
              fontSize: '1rem',
              lineHeight: 1.68,
              color: 'var(--text-secondary)',
            }}
          >
            {subtitle}
          </p>
        )}
      </div>
      {rightAction && <div style={{ flexShrink: 0 }}>{rightAction}</div>}
    </div>
  )
}
