'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'
import Link from 'next/link'

interface CompanyRole {
  id: string
  title: string
  location: string
  contractType?: string
  workMode?: string
  url?: string
}

interface LiveHiringCompany {
  id: string
  name: string
  slug?: string
  sector: string
  city: string
  summary: string
  isMorocco: boolean
  isRemote: boolean
  isVerifiedInternal: boolean
  openRoles: CompanyRole[]
  contractTypes: string[]
}

export default function CompaniesDirectoryPage() {
  const [companies, setCompanies] = useState<LiveHiringCompany[]>([])
  const [query, setQuery] = useState('')
  const [submittedQuery, setSubmittedQuery] = useState('')
  const [filter, setFilter] = useState<'all' | 'morocco' | 'remote' | 'cdi'>('all')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [lastUpdated, setLastUpdated] = useState<string | null>(null)

  // Company Dossier Modal
  const [selectedCompany, setSelectedCompany] = useState<LiveHiringCompany | null>(null)
  const [dossierText, setDossierText] = useState<string | null>(null)
  const [dossierLoading, setDossierLoading] = useState(false)

  const fetchCompanies = useCallback(
    async (opts?: { forceRefresh?: boolean; search?: string; region?: 'all' | 'morocco' | 'remote' }) => {
      if (opts?.forceRefresh) setRefreshing(true)
      else setLoading(true)

      try {
        const params = new URLSearchParams()
        const qVal = (opts?.search ?? submittedQuery).trim()
        const rVal = opts?.region ?? (filter === 'cdi' ? 'all' : filter)
        if (qVal) params.set('q', qVal)
        if (rVal && rVal !== 'all') params.set('region', rVal)
        if (opts?.forceRefresh) params.set('refresh', 'true')

        const qs = params.toString()
        const url = qs ? `/api/v1/public/hiring-companies?${qs}` : '/api/v1/public/hiring-companies'
        const res = await fetch(url)
        const json = await res.json().catch(() => null)
        if (res.ok && json?.success && Array.isArray(json.data)) {
          setCompanies(json.data)
          if (json.meta?.lastRefreshedAt) {
            setLastUpdated(
              new Date(json.meta.lastRefreshedAt).toLocaleTimeString('fr-FR', {
                hour: '2-digit',
                minute: '2-digit',
              })
            )
          }
        }
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [submittedQuery, filter]
  )

  // Automatic debounced live search as the user types (so typing "fes" immediately queries the live backend)
  useEffect(() => {
    const trimmed = query.trim()
    if (trimmed === submittedQuery) return
    const debounce = setTimeout(() => {
      setSubmittedQuery(trimmed)
    }, 450)
    return () => clearTimeout(debounce)
  }, [query, submittedQuery])

  // Initial load + automatic 5-minute refresh
  useEffect(() => {
    fetchCompanies({ search: submittedQuery, region: filter === 'cdi' ? 'all' : filter })
    const timer = setInterval(() => {
      fetchCompanies({ search: submittedQuery, region: filter === 'cdi' ? 'all' : filter })
    }, 5 * 60 * 1000)
    return () => clearInterval(timer)
  }, [submittedQuery, filter, fetchCompanies])

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setSubmittedQuery(query.trim())
  }

  const openCompanyDossier = async (company: LiveHiringCompany) => {
    setSelectedCompany(company)
    setDossierText(null)
    setDossierLoading(true)
    try {
      const rolesPreview = company.openRoles.slice(0, 4).map((r) => r.title).join(', ')
      const res = await fetch('/api/v1/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'candidate_coach',
          messages: [
            {
              role: 'user',
              content: `Prépare un dossier de présentation professionnel en français sur l'entreprise "${company.name}" (secteur : ${company.sector}, localisation : ${company.city}, postes actuellement ouverts : ${rolesPreview || 'divers'}). Structure la réponse en 3 sections courtes sans jamais utiliser le mot IA : 1) Activité et positionnement, 2) Compétences et qualités attendues, 3) Deux questions pertinentes à poser en entretien.`,
            },
          ],
        }),
      })
      const json = await res.json().catch(() => null)
      setDossierText(
        json?.data?.message ||
          `${company.name} recrute actuellement dans le domaine ${company.sector}. Préparez vos exemples concrets autour des postes ouverts ci-dessous.`
      )
    } catch {
      setDossierText(
        `Consultez les postes ouverts chez ${company.name} ci-dessous et vérifiez l'adéquation de votre CV avant de postuler.`
      )
    } finally {
      setDossierLoading(false)
    }
  }

  const normalizeStr = (s: string) =>
    s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

  const filtered = useMemo(() => {
    return companies.filter((c) => {
      if (filter === 'morocco' && !c.isMorocco) return false
      if (filter === 'remote' && !c.isRemote) return false
      if (filter === 'cdi' && !c.contractTypes.some((ct) => ct.toLowerCase() === 'cdi')) return false

      // Only filter client-side while typing before submitting; once submitted, trust backend live search results
      const typingQuery = query.trim()
      if (!typingQuery || normalizeStr(typingQuery) === normalizeStr(submittedQuery)) return true

      const q = normalizeStr(typingQuery)
      return (
        normalizeStr(c.name).includes(q) ||
        normalizeStr(c.sector).includes(q) ||
        normalizeStr(c.city).includes(q) ||
        c.openRoles.some((r) => normalizeStr(r.title).includes(q))
      )
    })
  }, [companies, query, submittedQuery, filter])

  return (
    <div style={{ maxWidth: '1220px', margin: '0 auto', padding: '52px 24px 96px' }}>
      {/* Executive Header */}
      <div style={{ marginBottom: '34px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '14px', flexWrap: 'wrap', marginBottom: '12px' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.76rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.09em', color: 'var(--accent-warm)' }}>
            <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#10B981' }} />
            <span>Entreprises vérifiées en temps réel</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {lastUpdated && (
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                Synchronisé à {lastUpdated} &middot; Auto 5 min
              </span>
            )}
            <button
              type="button"
              onClick={() => fetchCompanies({ forceRefresh: true })}
              disabled={refreshing}
              style={{
                padding: '7px 14px',
                borderRadius: '999px',
                border: '1px solid var(--border-default)',
                background: 'var(--bg-secondary)',
                color: 'var(--text-primary)',
                fontSize: '0.78rem',
                fontWeight: 700,
                cursor: refreshing ? 'wait' : 'pointer',
              }}
            >
              {refreshing ? 'Actualisation...' : 'Actualiser'}
            </button>
          </div>
        </div>

        <h1 style={{ margin: '0 0 10px', fontSize: 'clamp(2rem, 3.8vw, 3.1rem)', fontWeight: 800, lineHeight: 1.06, letterSpacing: '-0.03em', color: 'var(--text-primary)' }}>
          Entreprises qui{' '}
          <span style={{ fontFamily: "'Instrument Serif', Georgia, serif", fontStyle: 'italic', fontWeight: 400, color: 'var(--accent-warm)' }}>
            recrutent en ce moment.
          </span>
        </h1>
        <p style={{ margin: '0 0 26px', maxWidth: '640px', fontSize: '1rem', lineHeight: 1.65, color: 'var(--text-secondary)' }}>
          Organisations filtrées automatiquement à partir des offres actives. Ouvrez un dossier complet pour préparer vos échanges avant de postuler.
        </p>

        {/* Clean Unified Search & Filter Toolbar */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '14px',
            flexWrap: 'wrap',
            padding: '14px 18px',
            borderRadius: '18px',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-default)',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          <form onSubmit={handleSearchSubmit} style={{ display: 'flex', gap: '8px', flex: 1, minWidth: '260px', maxWidth: '520px' }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
              >
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher une entreprise, ville (ex. Rabat) ou métier..."
                style={{
                  width: '100%',
                  padding: '10px 12px 10px 38px',
                  borderRadius: '11px',
                  background: 'var(--bg-tertiary)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-primary)',
                  fontSize: '0.88rem',
                }}
              />
            </div>
            <button
              type="submit"
              style={{
                padding: '10px 16px',
                borderRadius: '11px',
                border: 'none',
                background: 'var(--text-primary)',
                color: 'var(--bg-primary)',
                fontSize: '0.84rem',
                fontWeight: 700,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              Rechercher
            </button>
          </form>

          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {[
              { id: 'all', label: 'Toutes' },
              { id: 'morocco', label: 'Maroc' },
              { id: 'remote', label: 'Télétravail' },
              { id: 'cdi', label: 'CDI' },
            ].map((pill) => {
              const active = filter === pill.id
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilter(pill.id as 'all' | 'morocco' | 'remote' | 'cdi')}
                  style={{
                    padding: '8px 15px',
                    borderRadius: '10px',
                    border: active ? '1px solid var(--text-primary)' : '1px solid var(--border-default)',
                    background: active ? 'var(--text-primary)' : 'transparent',
                    color: active ? 'var(--bg-primary)' : 'var(--text-secondary)',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {pill.label}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Crisp Executive Company Cards (Zero dark-on-dark, zero text overflow) */}
      {loading ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '20px' }}>
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} style={{ height: '250px', borderRadius: '22px', background: 'var(--bg-secondary)', border: '1px solid var(--border-default)', opacity: 0.55 }} />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div style={{ padding: '48px 28px', borderRadius: '24px', background: 'var(--bg-secondary)', border: '1px solid var(--border-default)', textAlign: 'center' }}>
          <h3 style={{ margin: '0 0 8px', fontSize: '1.16rem', fontWeight: 800 }}>Aucune entreprise sur ce critère</h3>
          <p style={{ margin: '0 0 20px', color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
            Élargissez votre filtre ou lancez une actualisation pour charger les organisations les plus récentes.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('')
              setSubmittedQuery('')
              setFilter('all')
            }}
            className="btn btn-primary"
          >
            Réinitialiser les filtres
          </button>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '22px' }}>
          {filtered.map((c) => (
            <article
              key={c.id}
              style={{
                padding: '24px',
                borderRadius: '22px',
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-default)',
                boxShadow: 'var(--shadow-sm)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '16px',
                minWidth: 0,
                overflow: 'hidden',
              }}
            >
              <div style={{ minWidth: 0 }}>
                {/* Top Row: Monogram + Name + Open Roles Count */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', marginBottom: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                    <div
                      style={{
                        width: '44px',
                        height: '44px',
                        borderRadius: '12px',
                        background: 'var(--bg-tertiary)',
                        border: '1px solid var(--border-strong)',
                        color: 'var(--accent-warm)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 800,
                        fontSize: '1.08rem',
                        flexShrink: 0,
                      }}
                    >
                      {c.name.charAt(0).toUpperCase()}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <h2
                        style={{
                          margin: 0,
                          fontSize: '1.12rem',
                          fontWeight: 800,
                          color: 'var(--text-primary)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {c.name}
                      </h2>
                      <div
                        style={{
                          fontSize: '0.78rem',
                          color: 'var(--text-muted)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {c.city}
                      </div>
                    </div>
                  </div>

                  <span
                    style={{
                      padding: '4px 10px',
                      borderRadius: '999px',
                      background: 'var(--accent-soft)',
                      color: 'var(--accent-warm)',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      flexShrink: 0,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {c.openRoles.length || 1} poste{(c.openRoles.length || 1) > 1 ? 's' : ''}
                  </span>
                </div>

                {/* Sector & Contract Pills */}
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '12px' }}>
                  <span style={{ padding: '4px 10px', borderRadius: '8px', background: 'var(--bg-tertiary)', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                    {c.sector}
                  </span>
                  {c.contractTypes.slice(0, 2).map((ct) => (
                    <span key={ct} style={{ padding: '4px 10px', borderRadius: '8px', background: 'var(--bg-tertiary)', border: '1px solid var(--border-subtle)', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                      {ct}
                    </span>
                  ))}
                </div>

                {/* Concise Factual Summary */}
                <p
                  style={{
                    margin: '0 0 14px',
                    fontSize: '0.86rem',
                    lineHeight: 1.58,
                    color: 'var(--text-secondary)',
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }}
                >
                  {c.summary}
                </p>

                {/* Open Roles List (Strictly bounded, zero overflow) */}
                {c.openRoles.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: 0 }}>
                    {c.openRoles.slice(0, 2).map((r) => (
                      <Link
                        key={r.id}
                        href={`/jobs?q=${encodeURIComponent(r.title)}`}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '8px',
                          padding: '8px 11px',
                          borderRadius: '10px',
                          background: 'var(--bg-tertiary)',
                          border: '1px solid var(--border-subtle)',
                          textDecoration: 'none',
                          color: 'var(--text-primary)',
                          fontSize: '0.81rem',
                          fontWeight: 600,
                          minWidth: 0,
                          overflow: 'hidden',
                        }}
                      >
                        <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {r.title}
                        </span>
                        <span style={{ color: 'var(--accent-warm)', flexShrink: 0 }}>&rarr;</span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              {/* Clean Action Footer */}
              <div style={{ display: 'flex', gap: '8px', paddingTop: '14px', borderTop: '1px solid var(--border-subtle)' }}>
                <button
                  type="button"
                  onClick={() => openCompanyDossier(c)}
                  style={{
                    flex: 1,
                    padding: '10px 14px',
                    borderRadius: '10px',
                    border: 'none',
                    background: 'var(--text-primary)',
                    color: 'var(--bg-primary)',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Dossier entreprise
                </button>
                <Link
                  href={c.slug ? `/companies/${c.slug}` : `/jobs?q=${encodeURIComponent(c.name)}`}
                  style={{
                    padding: '10px 14px',
                    borderRadius: '10px',
                    border: '1px solid var(--border-default)',
                    background: 'var(--bg-tertiary)',
                    color: 'var(--text-primary)',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    textDecoration: 'none',
                    whiteSpace: 'nowrap',
                  }}
                >
                  Voir les postes
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Executive Company Dossier Modal */}
      {selectedCompany && (
        <div
          onClick={() => setSelectedCompany(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 960,
            background: 'rgba(10, 10, 12, 0.56)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '680px',
              maxHeight: '86vh',
              overflowY: 'auto',
              borderRadius: '26px',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-strong)',
              boxShadow: 'var(--shadow-xl)',
              padding: '30px 32px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '14px', marginBottom: '18px' }}>
              <div>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.09em', color: 'var(--accent-warm)', marginBottom: '4px' }}>
                  Dossier Entreprise &amp; Préparation
                </div>
                <h2 style={{ margin: 0, fontSize: '1.55rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  {selectedCompany.name}
                </h2>
                <div style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                  {selectedCompany.sector} &middot; {selectedCompany.city}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCompany(null)}
                aria-label="Fermer le dossier"
                style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '10px',
                  border: '1px solid var(--border-default)',
                  background: 'var(--bg-tertiary)',
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                  fontWeight: 700,
                }}
              >
                ✕
              </button>
            </div>

            <div
              style={{
                padding: '20px',
                borderRadius: '16px',
                background: 'var(--bg-tertiary)',
                border: '1px solid var(--border-subtle)',
                marginBottom: '22px',
              }}
            >
              {dossierLoading ? (
                <div style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                  Préparation du dossier de présentation et des conseils d&apos;entretien pour {selectedCompany.name}...
                </div>
              ) : (
                <div style={{ fontSize: '0.92rem', color: 'var(--text-secondary)', lineHeight: 1.72, whiteSpace: 'pre-line' }}>
                  {dossierText}
                </div>
              )}
            </div>

            {selectedCompany.openRoles.length > 0 && (
              <div style={{ marginBottom: '22px' }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '10px' }}>
                  Postes actuellement ouverts ({selectedCompany.openRoles.length})
                </div>
                <div style={{ display: 'grid', gap: '8px' }}>
                  {selectedCompany.openRoles.map((r) => (
                    <Link
                      key={r.id}
                      href={`/jobs?q=${encodeURIComponent(r.title)}`}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '10px',
                        padding: '10px 14px',
                        borderRadius: '12px',
                        background: 'var(--bg-primary)',
                        border: '1px solid var(--border-default)',
                        textDecoration: 'none',
                        color: 'var(--text-primary)',
                        fontSize: '0.86rem',
                        fontWeight: 600,
                      }}
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.title}</span>
                      <span style={{ color: 'var(--accent-warm)', fontWeight: 700, flexShrink: 0 }}>Consulter &rarr;</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <Link
                href={`/jobs?q=${encodeURIComponent(selectedCompany.name)}`}
                className="btn btn-primary"
                style={{ flex: 1, textAlign: 'center', textDecoration: 'none', padding: '12px 18px', borderRadius: '11px' }}
              >
                Voir toutes les offres de {selectedCompany.name}
              </Link>
              <Link
                href="/analyze-cv"
                className="btn btn-secondary"
                style={{ textDecoration: 'none', padding: '12px 18px', borderRadius: '11px' }}
              >
                Tester mon CV
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
