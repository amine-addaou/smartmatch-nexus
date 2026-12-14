import React from 'react'

export function SurfaceCard({
  children,
  padding = '28px',
  accent = 'none',
  style,
}: {
  children: React.ReactNode
  padding?: string
  accent?: 'none' | 'cyan' | 'violet' | 'emerald'
  style?: React.CSSProperties
}) {
  const borderMap = {
    none: '1px solid var(--border-default)',
    cyan: '1px solid var(--accent-border, rgba(229, 195, 123, 0.4))',
    violet: '1px solid var(--accent-border, rgba(229, 195, 123, 0.4))',
    emerald: '1px solid var(--success-border, rgba(16, 185, 129, 0.32))',
  }

  return (
    <div
      className="glass-panel"
      style={{
        background: 'var(--bg-secondary)',
        border: borderMap[accent],
        borderRadius: '20px',
        padding,
        boxShadow: 'var(--shadow-sm)',
        transition: 'border-color 0.2s ease, transform 0.2s ease, box-shadow 0.2s ease',
        ...style,
      }}
    >
      {children}
    </div>
  )
}
