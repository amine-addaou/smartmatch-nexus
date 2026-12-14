import React from 'react'
import Link from 'next/link'

export function MetricTile({
  label,
  value,
  hint,
  accentColor = 'var(--cyan)',
}: {
  label: string
  value: React.ReactNode
  hint?: string
  accentColor?: string
}) {
  return (
    <div
      className="glass-panel"
      style={{
        padding: '22px',
        borderRadius: '18px',
        background: 'var(--bg-surface, rgba(17, 24, 39, 0.72))',
        border: '1px solid var(--border-default)',
      }}
    >
      <div
        style={{
          fontSize: '0.76rem',
          fontWeight: 800,
          textTransform: 'uppercase',
          letterSpacing: '0.06em',
          color: 'var(--text-secondary)',
          marginBottom: '8px',
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontSize: '2.1rem',
          fontWeight: 900,
          letterSpacing: '-0.03em',
          color: accentColor,
          lineHeight: 1.1,
        }}
      >
        {value}
      </div>
      {hint && (
        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '8px' }}>
          {hint}
        </div>
      )}
    </div>
  )
}

export function EmptyState({
  icon = '◇',
  title,
  description,
  actionHref,
  actionLabel,
  onAction,
}: {
  icon?: string
  title: string
  description: string
  actionHref?: string
  actionLabel?: string
  onAction?: () => void
}) {
  return (
    <div
      className="glass-panel"
      style={{
        padding: '48px 24px',
        textAlign: 'center',
        borderRadius: '20px',
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-default)',
      }}
    >
      <div style={{ fontSize: '2rem', marginBottom: '12px', color: 'var(--cyan)' }}>{icon}</div>
      <h3 style={{ margin: '0 0 8px', fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>
        {title}
      </h3>
      <p style={{ margin: '0 auto 20px', maxWidth: '480px', fontSize: '0.9rem', lineHeight: 1.6, color: 'var(--text-secondary)' }}>
        {description}
      </p>
      {actionHref && actionLabel && (
        <Link href={actionHref} className="btn btn-primary" style={{ textDecoration: 'none' }}>
          {actionLabel}
        </Link>
      )}
      {!actionHref && onAction && actionLabel && (
        <button type="button" onClick={onAction} className="btn btn-primary">
          {actionLabel}
        </button>
      )}
    </div>
  )
}
