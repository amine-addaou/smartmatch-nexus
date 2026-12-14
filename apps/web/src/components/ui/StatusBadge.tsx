import React from 'react'

export type BadgeTone = 'cyan' | 'violet' | 'emerald' | 'amber' | 'danger' | 'neutral'

const TONE_MAP: Record<BadgeTone, { bg: string; border: string; text: string }> = {
  cyan: {
    bg: 'var(--accent-soft, rgba(229, 195, 123, 0.14))',
    border: 'var(--accent-border, rgba(229, 195, 123, 0.35))',
    text: 'var(--accent-warm, #b45309)',
  },
  violet: {
    bg: 'var(--accent-soft, rgba(229, 195, 123, 0.14))',
    border: 'var(--accent-border, rgba(229, 195, 123, 0.35))',
    text: 'var(--accent-warm, #b45309)',
  },
  emerald: {
    bg: 'var(--success-bg, rgba(16, 185, 129, 0.12))',
    border: 'var(--success-border, rgba(16, 185, 129, 0.32))',
    text: 'var(--success, #059669)',
  },
  amber: {
    bg: 'var(--accent-soft, rgba(229, 195, 123, 0.14))',
    border: 'var(--accent-border, rgba(229, 195, 123, 0.35))',
    text: 'var(--accent-warm, #b45309)',
  },
  danger: {
    bg: 'var(--danger-bg, rgba(239, 68, 68, 0.1))',
    border: 'var(--danger-border, rgba(239, 68, 68, 0.3))',
    text: 'var(--danger, #dc2626)',
  },
  neutral: {
    bg: 'var(--bg-tertiary)',
    border: 'var(--border-default)',
    text: 'var(--text-secondary)',
  },
}

export function StatusBadge({
  children,
  tone = 'neutral',
  style,
}: {
  children: React.ReactNode
  tone?: BadgeTone
  style?: React.CSSProperties
}) {
  const palette = TONE_MAP[tone]
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        padding: '4px 11px',
        borderRadius: '999px',
        fontSize: '0.74rem',
        fontWeight: 700,
        letterSpacing: '0.02em',
        background: palette.bg,
        border: `1px solid ${palette.border}`,
        color: palette.text,
        whiteSpace: 'nowrap',
        ...style,
      }}
    >
      {children}
    </span>
  )
}
