'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { useRouter } from 'next/navigation'

interface SearchItem {
  id: string
  userId?: string
  category: 'jobs' | 'companies' | 'candidates' | 'recruiters' | 'posts'
  title: string
  subtitle: string
  description?: string
  badge?: string
  url: string
  avatarUrl?: string
  tags?: string[]
}

interface SearchResults {
  jobs: SearchItem[]
  companies: SearchItem[]
  candidates: SearchItem[]
  recruiters: SearchItem[]
  posts: SearchItem[]
}

type CategoryKey = 'all' | 'jobs' | 'companies' | 'candidates' | 'posts'

const CATEGORIES: { key: CategoryKey; label: string }[] = [
  { key: 'all', label: 'Tout' },
  { key: 'jobs', label: 'Offres' },
  { key: 'companies', label: 'Entreprises' },
  { key: 'candidates', label: 'Talents' },
  { key: 'posts', label: 'Publications' },
]

const SUGGESTIONS = ['Cybersécurité', 'Full-Stack', 'Data & Cloud', 'Casablanca', 'Rabat', 'Fès', 'Télétravail']

const CATEGORY_LABELS: Record<SearchItem['category'], string> = {
  jobs: 'Offre',
  companies: 'Entreprise',
  candidates: 'Talent',
  recruiters: 'Recruteur',
  posts: 'Publication',
}

export function GlobalSearchModal({
  isOpen,
  onClose,
}: {
  isOpen: boolean
  onClose: () => void
  isAuthenticated?: boolean
}) {
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [activeCategory, setActiveCategory] = useState<CategoryKey>('all')
  const [loading, setLoading] = useState(false)
  const [results, setResults] = useState<SearchResults>({
    jobs: [],
    companies: [],
    candidates: [],
    recruiters: [],
    posts: [],
  })
  const [selectedIndex, setSelectedIndex] = useState(-1)
  const inputRef = useRef<HTMLInputElement>(null)
  const debounceRef = useRef<NodeJS.Timeout | null>(null)

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 40)
      setSelectedIndex(-1)
    } else {
      setQuery('')
      setResults({ jobs: [], companies: [], candidates: [], recruiters: [], posts: [] })
      setSelectedIndex(-1)
    }
  }, [isOpen])

  useEffect(() => {
    if (!query.trim()) {
      setResults({ jobs: [], companies: [], candidates: [], recruiters: [], posts: [] })
      setLoading(false)
      return
    }

    if (debounceRef.current) clearTimeout(debounceRef.current)
    setLoading(true)

    debounceRef.current = setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          q: query.trim(),
          category: activeCategory,
          limit: '6',
        })
        const res = await fetch(`/api/v1/search?${params.toString()}`, { credentials: 'include' })
        if (res.ok) {
          const json = await res.json()
          if (json.success && json.results) {
            setResults({
              jobs: json.results.jobs || [],
              companies: json.results.companies || [],
              candidates: json.results.candidates || [],
              recruiters: json.results.recruiters || [],
              posts: json.results.posts || [],
            })
          }
        }
      } catch {
        // silent fallback
      } finally {
        setLoading(false)
      }
    }, 220)

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [query, activeCategory])

  const flatItems: SearchItem[] = [
    ...(activeCategory === 'all' || activeCategory === 'jobs' ? results.jobs : []),
    ...(activeCategory === 'all' || activeCategory === 'companies' ? results.companies : []),
    ...(activeCategory === 'all' || activeCategory === 'candidates' ? [...results.candidates, ...results.recruiters] : []),
    ...(activeCategory === 'all' || activeCategory === 'posts' ? results.posts : []),
  ]

  const navigateTo = useCallback(
    (item: SearchItem) => {
      onClose()
      if (item.url.startsWith('http')) {
        window.open(item.url, '_blank', 'noopener,noreferrer')
      } else {
        router.push(item.url)
      }
    },
    [onClose, router]
  )

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose()
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelectedIndex((prev) => (flatItems.length ? (prev + 1) % flatItems.length : -1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelectedIndex((prev) => (flatItems.length ? (prev <= 0 ? flatItems.length - 1 : prev - 1) : -1))
    } else if (e.key === 'Enter') {
      if (selectedIndex >= 0 && flatItems[selectedIndex]) {
        e.preventDefault()
        navigateTo(flatItems[selectedIndex]!)
      } else if (query.trim()) {
        e.preventDefault()
        onClose()
        router.push(`/jobs?q=${encodeURIComponent(query.trim())}`)
      }
    }
  }

  if (!isOpen) return null

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 400,
        background: 'rgba(18, 18, 20, 0.45)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        padding: '10vh 16px 24px',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        role="dialog"
        aria-modal="true"
        aria-label="Recherche globale"
        style={{
          width: '100%',
          maxWidth: '640px',
          borderRadius: '22px',
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border-default)',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.24)',
          overflow: 'hidden',
        }}
      >
        {/* Minimal Spotlight Input */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            padding: '16px 20px',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ color: 'var(--accent-warm)', flexShrink: 0 }}>
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setSelectedIndex(-1)
            }}
            placeholder="Rechercher un poste, une entreprise, un membre..."
            style={{
              flex: 1,
              border: 'none',
              outline: 'none',
              background: 'transparent',
              color: 'var(--text-primary)',
              fontSize: '0.98rem',
              fontWeight: 500,
            }}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              style={{
                border: 'none',
                background: 'transparent',
                color: 'var(--text-muted)',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Effacer
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '4px 8px',
              borderRadius: '7px',
              border: '1px solid var(--border-default)',
              background: 'var(--bg-tertiary)',
              color: 'var(--text-muted)',
              fontSize: '0.7rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            ESC
          </button>
        </div>

        {/* Clean Minimal Category Bar */}
        <div
          style={{
            display: 'flex',
            gap: '4px',
            padding: '8px 16px',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--bg-tertiary)',
            overflowX: 'auto',
          }}
        >
          {CATEGORIES.map((cat) => {
            const active = activeCategory === cat.key
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => setActiveCategory(cat.key)}
                style={{
                  padding: '5px 12px',
                  borderRadius: '999px',
                  border: 'none',
                  background: active ? 'var(--text-primary)' : 'transparent',
                  color: active ? 'var(--bg-primary)' : 'var(--text-secondary)',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                {cat.label}
              </button>
            )
          })}
        </div>

        {/* Body */}
        <div style={{ maxHeight: '380px', overflowY: 'auto', padding: '14px 16px' }}>
          {!query.trim() ? (
            <div>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '10px', paddingLeft: '4px' }}>
                Accès rapide
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setQuery(s)}
                    style={{
                      padding: '7px 14px',
                      borderRadius: '999px',
                      border: '1px solid var(--border-default)',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-primary)',
                      fontSize: '0.82rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : loading ? (
            <div style={{ padding: '28px 0', textAlign: 'center', fontSize: '0.88rem', color: 'var(--text-muted)' }}>
              Recherche en cours...
            </div>
          ) : flatItems.length === 0 ? (
            <div style={{ padding: '28px 12px', textAlign: 'center' }}>
              <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)', marginBottom: '6px' }}>
                Aucun résultat immédiat pour « {query} »
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose()
                  router.push(`/jobs?q=${encodeURIComponent(query.trim())}`)
                }}
                style={{
                  marginTop: '6px',
                  padding: '8px 16px',
                  borderRadius: '10px',
                  border: 'none',
                  background: 'var(--text-primary)',
                  color: 'var(--bg-primary)',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Lancer une recherche complète dans les offres →
              </button>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: '4px' }}>
              {flatItems.map((item, idx) => {
                const selected = idx === selectedIndex
                return (
                  <button
                    key={`${item.category}-${item.id}`}
                    type="button"
                    onClick={() => navigateTo(item)}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px',
                      padding: '10px 12px',
                      borderRadius: '12px',
                      border: 'none',
                      background: selected ? 'var(--bg-tertiary)' : 'transparent',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {item.title}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {item.subtitle}
                      </div>
                    </div>
                    <span
                      style={{
                        padding: '3px 9px',
                        borderRadius: '999px',
                        background: 'var(--accent-soft)',
                        color: 'var(--accent-warm)',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        flexShrink: 0,
                      }}
                    >
                      {CATEGORY_LABELS[item.category]}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
