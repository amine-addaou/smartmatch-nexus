'use client'

// ==============================================================================
// SmartMatch Nexus — Professional Jobs Search Engine & Explorer (/jobs)
// Multi-source Real-time Aggregation: Local Postgres + Arbeitnow + Remotive + Web
// Provider Independent • Live Filters • Favorites • Job Details Slide-over Drawer
// ==============================================================================

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { useTranslation } from '@/lib/i18n'
import { JobApplyModal } from '@/components/JobApplyModal'
import { NexusAIChat } from '@/components/NexusAIChat'

interface JobOffer {
  id: string
  title: string
  company: string
  companyLogo?: string
  location: string
  country?: string
  contractType: string
  workMode: string
  description: string
  summary?: string
  salaryMin?: number
  salaryMax?: number
  salaryCurrency?: string
  skills: string[]
  url: string
  source: string
  sourceType: string
  sourceLabel?: string
  publishedAt: string
  isRemote: boolean
  tags?: string[]
}

const FAVORITES_KEY = 'smn_job_favorites'

// Client-side HTML stripper (sécurité double-passe, identique au backend)
function stripHtmlClient(input: string): string {
  if (!input) return ''
  let text = input.replace(/<[^>]*>/g, ' ')
  text = text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
  text = text.replace(/<[^>]*>/g, ' ')
  return text.replace(/\s+/g, ' ').trim()
}

export default function PublicJobsPage() {
  const { t } = useTranslation()
  const [jobs, setJobs] = useState<JobOffer[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [location, setLocation] = useState('')
  const [contractType, setContractType] = useState('all')
  const [workMode, setWorkMode] = useState('all')
  const [source, setSource] = useState<'all' | 'internal' | 'external' | 'web'>('all')
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalJobs, setTotalJobs] = useState(0)
  const [activeSources, setActiveSources] = useState<string[]>([])
  const [selectedJob, setSelectedJob] = useState<JobOffer | null>(null)
  const [favorites, setFavorites] = useState<string[]>([])
  const [showOnlyFavorites, setShowOnlyFavorites] = useState(false)
  const [executionTime, setExecutionTime] = useState<number | null>(null)
  const [currentUser, setCurrentUser] = useState<any>(null)
  const [candidateProfile, setCandidateProfile] = useState<any>(null)
  const [candidateSkills, setCandidateSkills] = useState<any[]>([])
  const [applyJobTarget, setApplyJobTarget] = useState<JobOffer | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const initializedFromUrlRef = useRef(false)

  // Load auth state + candidate profile for A-to-Z intelligent application modal
  useEffect(() => {
    fetch('/api/v1/auth/me', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.success && d.data?.user) {
          setCurrentUser(d.data.user)
          if (d.data.user.role === 'candidate') {
            fetch('/api/v1/candidates/me/profile', { credentials: 'include' })
              .then((pr) => (pr.ok ? pr.json() : null))
              .then((pd) => {
                if (pd?.success && pd.data) {
                  setCandidateProfile({
                    ...(pd.data.profile || {}),
                    experiences: pd.data.experiences || [],
                    educations: pd.data.educations || [],
                  })
                  setCandidateSkills(pd.data.skills || [])
                  if (pd.data.user) setCurrentUser(pd.data.user)
                }
              })
              .catch(() => {})
          }
        }
      })
      .catch(() => {})
  }, [])

  // Load favorites from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem(FAVORITES_KEY)
      if (stored) setFavorites(JSON.parse(stored))
    } catch {
      // ignore
    }
  }, [])

  const toggleFavorite = (jobId: string, e: React.MouseEvent) => {
    e.stopPropagation()
    const updated = favorites.includes(jobId)
      ? favorites.filter((id) => id !== jobId)
      : [...favorites, jobId]
    setFavorites(updated)
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(updated))
    } catch {
      // ignore
    }
  }

  const loadJobs = async (targetPage = 1, overrideSearch?: string, overrideLocation?: string, forceRefresh = false) => {
    if (forceRefresh) setRefreshing(true)
    else setLoading(true)
    setSearchError(null)
    try {
      const qSearch = (overrideSearch !== undefined ? overrideSearch : search).trim()
      const qLoc = (overrideLocation !== undefined ? overrideLocation : location).trim()
      const params = new URLSearchParams()
      if (qSearch) params.append('search', qSearch)
      if (qLoc) params.append('city', qLoc)
      if (contractType && contractType !== 'all') params.append('contractType', contractType)
      if (workMode && workMode !== 'all') params.append('workMode', workMode)
      if (source && source !== 'all') params.append('source', source)
      if (forceRefresh) params.append('refresh', 'true')
      params.append('page', String(targetPage))
      params.append('limit', '20')

      const res = await fetch(`/api/v1/jobs?${params.toString()}`, { credentials: 'include' })
      if (res.ok) {
        const json = await res.json()
        if (json.success) {
          setJobs(json.data || [])
          setTotalJobs(json.meta?.total || 0)
          setTotalPages(json.meta?.totalPages || 1)
          setPage(json.meta?.page || 1)
          setActiveSources(json.meta?.providersSucceeded || [])
          setExecutionTime(json.meta?.executionTimeMs || null)
        } else {
          setSearchError(json.error?.message || 'Recherche indisponible')
        }
      } else {
        setSearchError(`Impossible de joindre le moteur d'offres (HTTP ${res.status}). Vérifiez que le serveur API est démarré.`)
      }
    } catch (err) {
      console.error('Erreur chargement des offres:', err)
      setSearchError('Impossible de joindre le serveur API des offres.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    if (!initializedFromUrlRef.current && typeof window !== 'undefined') {
      initializedFromUrlRef.current = true
      const urlParams = new URLSearchParams(window.location.search)
      const qParam = urlParams.get('q') || urlParams.get('search') || ''
      const cityParam = urlParams.get('city') || ''
      if (qParam) setSearch(qParam)
      if (cityParam) setLocation(cityParam)
      loadJobs(1, qParam, cityParam)
      return
    }
    loadJobs(1)
  }, [contractType, workMode, source])

  const displayedJobs = showOnlyFavorites
    ? jobs.filter((j) => favorites.includes(j.id))
    : jobs

  return (
    <div style={{ maxWidth: '1240px', margin: '0 auto', padding: '30px 20px 80px' }}>
      {/* Header Banner */}
      <div style={{ textAlign: 'center', marginBottom: '32px' }}>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '5px 14px',
            borderRadius: '20px',
            background: 'rgba(180, 83, 9, 0.08)',
            border: '1px solid rgba(180, 83, 9, 0.25)',
            color: 'var(--cyan)',
            fontSize: '0.78rem',
            fontWeight: 800,
            textTransform: 'uppercase',
            letterSpacing: '0.8px',
            marginBottom: '16px',
          }}
        >
          <span>🌐 Moteur Multi-Sources • Protocole Zéro-Search</span>
        </div>

        <h1
          style={{
            fontSize: '2.6rem',
            fontWeight: 900,
            lineHeight: 1.15,
            color: 'var(--text-primary)',
            marginBottom: '12px',
          }}
        >
          Offres d'emploi{' '}
          <span
            style={{
              background: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            }}
          >
            Nexus Direct
          </span>
        </h1>
        <p
          style={{
            color: 'var(--text-secondary)',
            fontSize: '1.05rem',
            maxWidth: '680px',
            margin: '0 auto',
            lineHeight: 1.6,
          }}
        >
          Explorez des opportunités réelles consolidées en temps réel depuis le vivier souverain Nexus, les APIs européennes ouvertes et le Web.
        </p>
      </div>

      {/* Main Search Bar & Location Card */}
      <div
        style={{
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-default)',
          borderRadius: '20px',
          padding: '16px',
          boxShadow: 'var(--shadow-md)',
          marginBottom: '20px',
        }}
      >
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          {/* Keyword Search */}
          <div style={{ flex: 2, minWidth: '260px', position: 'relative' }}>
            <span
              style={{
                position: 'absolute',
                left: '14px',
                top: '50%',
                transform: 'translateY(-50%)',
                fontSize: '1.1rem',
                color: 'var(--text-muted)',
              }}
            >
              💼
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') loadJobs(1)
              }}
              placeholder="Poste, compétence ou technologie (ex: Cybersécurité, React, Cloud, DevOps)..."
              style={{
                width: '100%',
                padding: '13px 14px 13px 44px',
                borderRadius: '12px',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-input)',
                color: 'var(--text-primary)',
                fontSize: '0.92rem',
                fontWeight: 500,
                outline: 'none',
              }}
            />
          </div>

          {/* Location Search */}
          <div style={{ flex: 1, minWidth: '180px', position: 'relative' }}>
            <span
              style={{
                position: 'absolute',
                left: '14px',
                top: '50%',
                transform: 'translateY(-50%)',
                fontSize: '1.1rem',
                color: 'var(--text-muted)',
              }}
            >
              📍
            </span>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') loadJobs(1)
              }}
              placeholder="Ville ou pays (ex: Paris, Remote)..."
              style={{
                width: '100%',
                padding: '13px 14px 13px 44px',
                borderRadius: '12px',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-input)',
                color: 'var(--text-primary)',
                fontSize: '0.92rem',
                fontWeight: 500,
                outline: 'none',
              }}
            />
          </div>

          {/* Search Button */}
          <button
            onClick={() => loadJobs(1)}
            style={{
              padding: '13px 26px',
              borderRadius: '12px',
              border: 'none',
              background: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)',
              color: '#030712',
              fontWeight: 800,
              fontSize: '0.94rem',
              cursor: 'pointer',
              boxShadow: '0 4px 15px rgba(180, 83, 9, 0.25)',
              transition: 'transform 0.15s',
              whiteSpace: 'nowrap',
            }}
          >
            🔍 Rechercher
          </button>
        </div>

        {/* Suggestion Chips */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '14px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>
            Suggestions :
          </span>
          {[
            'Cybersécurité',
            'Ingénieur Cloud',
            'Full Stack TypeScript',
            'DevOps & CI/CD',
            'IA & Python',
            'Télétravail',
          ].map((chip) => (
            <button
              key={chip}
              onClick={() => {
                setSearch(chip)
                loadJobs(1, chip)
              }}
              style={{
                padding: '4px 10px',
                borderRadius: '8px',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-tertiary)',
                color: 'var(--text-secondary)',
                fontSize: '0.76rem',
                cursor: 'pointer',
                transition: 'all 0.15s',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.color = 'var(--cyan)'
                e.currentTarget.style.borderColor = 'rgba(180, 83, 9, 0.3)'
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.color = 'var(--text-secondary)'
                e.currentTarget.style.borderColor = 'var(--border-subtle)'
              }}
            >
              {chip}
            </button>
          ))}
        </div>
      </div>

      {/* Filter Toolbar */}
      {searchError && (
        <div
          style={{
            marginBottom: '20px',
            padding: '14px 18px',
            borderRadius: '14px',
            background: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid rgba(239, 68, 68, 0.35)',
            color: '#F87171',
            fontSize: '0.9rem',
            fontWeight: 600,
          }}
        >
          ⚠️ {searchError}
        </div>
      )}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          flexWrap: 'wrap',
          marginBottom: '24px',
          padding: '12px 18px',
          borderRadius: '16px',
          background: 'var(--bg-tertiary)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          {/* Contract Type */}
          <select
            value={contractType}
            onChange={(e) => setContractType(e.target.value)}
            style={{
              padding: '8px 12px',
              borderRadius: '10px',
              border: '1px solid var(--border-default)',
              background: 'var(--bg-secondary)',
              color: 'var(--text-primary)',
              fontSize: '0.82rem',
              fontWeight: 600,
              outline: 'none',
              cursor: 'pointer',
            }}
          >
            <option value="all">Tous les contrats</option>
            <option value="CDI">CDI</option>
            <option value="CDD">CDD</option>
            <option value="Freelance">Freelance</option>
            <option value="Stage">Stage</option>
            <option value="Alternance">Alternance</option>
          </select>

          {/* Work Mode */}
          <select
            value={workMode}
            onChange={(e) => setWorkMode(e.target.value)}
            style={{
              padding: '8px 12px',
              borderRadius: '10px',
              border: '1px solid var(--border-default)',
              background: 'var(--bg-secondary)',
              color: 'var(--text-primary)',
              fontSize: '0.82rem',
              fontWeight: 600,
              outline: 'none',
              cursor: 'pointer',
            }}
          >
            <option value="all">Tous les modes</option>
            <option value="remote">100% Télétravail</option>
            <option value="hybrid">Hybride</option>
            <option value="onsite">Sur site</option>
          </select>

          {/* Source Filter */}
          <select
            value={source}
            onChange={(e) => setSource(e.target.value as any)}
            style={{
              padding: '8px 12px',
              borderRadius: '10px',
              border: '1px solid var(--border-default)',
              background: 'var(--bg-secondary)',
              color: 'var(--text-primary)',
              fontSize: '0.82rem',
              fontWeight: 600,
              outline: 'none',
              cursor: 'pointer',
            }}
          >
            <option value="all">Toutes les sources</option>
            <option value="internal">Offres Vérifiées Nexus</option>
            <option value="external">APIs Ouvertes (Arbeitnow & Remotive)</option>
            <option value="web">Recherche Web Live</option>
          </select>

          {/* Favorites Filter Toggle */}
          <button
            onClick={() => setShowOnlyFavorites((prev) => !prev)}
            style={{
              padding: '8px 14px',
              borderRadius: '10px',
              border: showOnlyFavorites ? '1px solid #F59E0B' : '1px solid var(--border-default)',
              background: showOnlyFavorites ? 'rgba(245, 158, 11, 0.15)' : 'var(--bg-secondary)',
              color: showOnlyFavorites ? '#F59E0B' : 'var(--text-secondary)',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <span>★</span>
            <span>Mes Favoris ({favorites.length})</span>
          </button>

          {/* Refresh Live Jobs Button */}
          <button
            type="button"
            disabled={refreshing}
            onClick={() => loadJobs(1, undefined, undefined, true)}
            style={{
              padding: '8px 14px',
              borderRadius: '10px',
              border: '1px solid var(--border-default)',
              background: 'var(--text-primary)',
              color: 'var(--bg-primary)',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: refreshing ? 'wait' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <span>{refreshing ? 'Actualisation...' : '↻ Actualiser'}</span>
          </button>
        </div>

        {/* Counter and Latency */}
        <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
          <strong>{totalJobs}</strong> offre{totalJobs > 1 ? 's' : ''} disponible{totalJobs > 1 ? 's' : ''}
          {executionTime && <span style={{ color: 'var(--text-muted)' }}> ({executionTime} ms)</span>}
        </div>
      </div>

      {/* Active Sources Badges */}
      {activeSources.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '20px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 700 }}>
            Sources connectées :
          </span>
          {activeSources.map((s, idx) => (
            <span
              key={idx}
              style={{
                fontSize: '0.7rem',
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: '6px',
                background: 'rgba(16, 185, 129, 0.1)',
                color: '#10B981',
                border: '1px solid rgba(16, 185, 129, 0.25)',
              }}
            >
              ● {s}
            </span>
          ))}
        </div>
      )}

      {/* Main Jobs Listing */}
      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', padding: '20px 0' }}>
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              style={{
                padding: '24px',
                borderRadius: '16px',
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-subtle)',
                height: '140px',
                animation: 'pulse 1.5s infinite',
              }}
            />
          ))}
        </div>
      ) : displayedJobs.length === 0 ? (
        <div
          style={{
            padding: '60px 20px',
            textAlign: 'center',
            borderRadius: '20px',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-default)',
          }}
        >
          <div style={{ fontSize: '3rem', marginBottom: '14px' }}>🔍</div>
          <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '8px' }}>
            Aucune offre ne correspond à ces critères
          </h3>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', maxWidth: '480px', margin: '0 auto 20px' }}>
            Élargissez votre recherche en sélectionnant « Toutes les sources » ou en testant des mots-clés plus généraux.
          </p>
          <button
            onClick={() => {
              setSearch('')
              setLocation('')
              setContractType('all')
              setWorkMode('all')
              setSource('all')
              setShowOnlyFavorites(false)
              setTimeout(() => loadJobs(1), 50)
            }}
            style={{
              padding: '10px 20px',
              borderRadius: '10px',
              border: '1px solid var(--cyan)',
              background: 'transparent',
              color: 'var(--cyan)',
              fontWeight: 700,
              fontSize: '0.88rem',
              cursor: 'pointer',
            }}
          >
            Réinitialiser les filtres
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {displayedJobs.map((job) => {
            const isFav = favorites.includes(job.id)
            return (
              <div
                key={job.id}
                onClick={() => setSelectedJob(job)}
                style={{
                  padding: '22px 24px',
                  borderRadius: '16px',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-default)',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  position: 'relative',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = 'rgba(180, 83, 9, 0.4)'
                  e.currentTarget.style.transform = 'translateY(-2px)'
                  e.currentTarget.style.boxShadow = 'var(--shadow-md)'
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = 'var(--border-default)'
                  e.currentTarget.style.transform = 'translateY(0)'
                  e.currentTarget.style.boxShadow = 'none'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px', flexWrap: 'wrap' }}>
                  <div style={{ flex: 1, minWidth: '280px' }}>
                    {/* Source & Contract Badges */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' }}>
                      <span
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 800,
                          padding: '2px 8px',
                          borderRadius: '6px',
                          background:
                            job.source === 'SmartMatch Nexus'
                              ? 'rgba(180, 83, 9, 0.15)'
                              : job.source === 'Arbeitnow'
                              ? 'rgba(180, 83, 9, 0.15)'
                              : 'rgba(59, 130, 246, 0.15)',
                          color:
                            job.source === 'SmartMatch Nexus'
                              ? 'var(--cyan)'
                              : job.source === 'Arbeitnow'
                              ? 'var(--accent-warm)'
                              : 'var(--text-secondary)',
                          border: '1px solid var(--border-subtle)',
                          textTransform: 'uppercase',
                        }}
                      >
                        {job.sourceLabel || job.source}
                      </span>

                      <span
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: '6px',
                          background: 'var(--bg-tertiary)',
                          color: 'var(--text-secondary)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        {job.contractType}
                      </span>

                      {job.isRemote && (
                        <span
                          style={{
                            fontSize: '0.68rem',
                            fontWeight: 700,
                            padding: '2px 8px',
                            borderRadius: '6px',
                            background: 'rgba(16, 185, 129, 0.12)',
                            color: '#10B981',
                            border: '1px solid rgba(16, 185, 129, 0.25)',
                          }}
                        >
                          🟢 Télétravail
                        </span>
                      )}
                    </div>

                    {/* Job Title */}
                    <h2
                      style={{
                        fontSize: '1.25rem',
                        fontWeight: 800,
                        color: 'var(--text-primary)',
                        marginBottom: '4px',
                      }}
                    >
                      {job.title}
                    </h2>

                    {/* Company & Location */}
                    <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', margin: '0 0 10px 0' }}>
                      <strong>{job.company}</strong> &middot; {job.location}
                    </p>
                  </div>

                  {/* Actions & Salary */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    {job.salaryMin && (
                      <span
                        style={{
                          padding: '5px 10px',
                          borderRadius: '8px',
                          background: 'rgba(52, 211, 153, 0.12)',
                          color: '#34D399',
                          fontSize: '0.82rem',
                          fontWeight: 700,
                        }}
                      >
                        {job.salaryMin.toLocaleString()} {job.salaryMax ? `- ${job.salaryMax.toLocaleString()}` : ''} {job.salaryCurrency || 'EUR'}
                      </span>
                    )}

                    {/* Bookmark Button */}
                    <button
                      onClick={(e) => toggleFavorite(job.id, e)}
                      style={{
                        width: '36px',
                        height: '36px',
                        borderRadius: '10px',
                        border: isFav ? '1px solid #F59E0B' : '1px solid var(--border-default)',
                        background: isFav ? 'rgba(245, 158, 11, 0.15)' : 'var(--bg-tertiary)',
                        color: isFav ? '#F59E0B' : 'var(--text-muted)',
                        fontSize: '1.1rem',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                      title={isFav ? 'Retirer des favoris' : 'Enregistrer dans mes favoris'}
                    >
                      {isFav ? '★' : '☆'}
                    </button>

                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        setSelectedJob(job)
                      }}
                      style={{
                        padding: '8px 16px',
                        borderRadius: '10px',
                        border: '1px solid rgba(180, 83, 9, 0.3)',
                        background: 'rgba(180, 83, 9, 0.08)',
                        color: 'var(--cyan)',
                        fontSize: '0.84rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Voir détails →
                    </button>
                  </div>
                </div>

                {/* Snippet */}
                <p
                  style={{
                    color: 'var(--text-secondary)',
                    fontSize: '0.88rem',
                    lineHeight: 1.6,
                    margin: '0 0 12px 0',
                  }}
                >
                  {stripHtmlClient(job.summary || job.description).slice(0, 220) + (job.description.length > 220 ? '...' : '')}
                </p>

                {/* Skills tags */}
                {job.skills && job.skills.length > 0 && (
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {job.skills.slice(0, 6).map((sk, i) => (
                      <span
                        key={i}
                        style={{
                          fontSize: '0.74rem',
                          fontWeight: 600,
                          padding: '3px 8px',
                          borderRadius: '6px',
                          background: 'var(--bg-tertiary)',
                          color: 'var(--text-secondary)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        {sk}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', marginTop: '36px' }}>
          <button
            onClick={() => loadJobs(Math.max(1, page - 1))}
            disabled={page <= 1}
            style={{
              padding: '8px 16px',
              borderRadius: '10px',
              border: '1px solid var(--border-default)',
              background: 'var(--bg-secondary)',
              color: page <= 1 ? 'var(--text-muted)' : 'var(--text-primary)',
              fontSize: '0.85rem',
              fontWeight: 700,
              cursor: page <= 1 ? 'not-allowed' : 'pointer',
            }}
          >
            ← Précédent
          </button>

          <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', padding: '0 10px' }}>
            Page {page} sur {totalPages}
          </span>

          <button
            onClick={() => loadJobs(Math.min(totalPages, page + 1))}
            disabled={page >= totalPages}
            style={{
              padding: '8px 16px',
              borderRadius: '10px',
              border: '1px solid var(--border-default)',
              background: 'var(--bg-secondary)',
              color: page >= totalPages ? 'var(--text-muted)' : 'var(--text-primary)',
              fontSize: '0.85rem',
              fontWeight: 700,
              cursor: page >= totalPages ? 'not-allowed' : 'pointer',
            }}
          >
            Suivant →
          </button>
        </div>
      )}

      {/* Job Details Slide-over Drawer */}
      {selectedJob && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(3, 7, 18, 0.75)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            justifyContent: 'flex-end',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedJob(null)
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '640px',
              height: '100%',
              background: 'var(--bg-secondary)',
              borderLeft: '1px solid var(--border-default)',
              boxShadow: 'var(--shadow-xl)',
              padding: '32px 28px',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              animation: 'slideInRight 0.2s ease-out',
            }}
          >
            <div>
              {/* Drawer Top Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    padding: '3px 10px',
                    borderRadius: '6px',
                    background: 'rgba(180, 83, 9, 0.12)',
                    color: 'var(--cyan)',
                    border: '1px solid rgba(180, 83, 9, 0.25)',
                    textTransform: 'uppercase',
                  }}
                >
                  {selectedJob.sourceLabel || selectedJob.source}
                </span>

                <button
                  onClick={() => setSelectedJob(null)}
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-tertiary)',
                    color: 'var(--text-primary)',
                    fontSize: '1rem',
                    cursor: 'pointer',
                  }}
                >
                  ✕
                </button>
              </div>

              {/* Title & Company */}
              <h2 style={{ fontSize: '1.5rem', fontWeight: 900, color: 'var(--text-primary)', marginBottom: '8px' }}>
                {selectedJob.title}
              </h2>
              <div style={{ fontSize: '0.94rem', color: 'var(--text-secondary)', marginBottom: '16px' }}>
                <strong>{selectedJob.company}</strong> &middot; {selectedJob.location} &middot; {selectedJob.contractType}
              </div>

              {/* Badges Bar */}
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '24px' }}>
                <span style={{ padding: '4px 10px', borderRadius: '8px', background: 'var(--bg-tertiary)', fontSize: '0.8rem', color: 'var(--text-primary)' }}>
                  Contrat : {selectedJob.contractType}
                </span>
                <span style={{ padding: '4px 10px', borderRadius: '8px', background: 'var(--bg-tertiary)', fontSize: '0.8rem', color: 'var(--text-primary)' }}>
                  Mode : {selectedJob.isRemote ? 'Télétravail' : selectedJob.workMode}
                </span>
                {selectedJob.salaryMin && (
                  <span style={{ padding: '4px 10px', borderRadius: '8px', background: 'rgba(52, 211, 153, 0.12)', color: '#34D399', fontSize: '0.8rem', fontWeight: 700 }}>
                    💰 {selectedJob.salaryMin.toLocaleString()} {selectedJob.salaryMax ? `- ${selectedJob.salaryMax.toLocaleString()}` : ''} {selectedJob.salaryCurrency || 'EUR'}
                  </span>
                )}
              </div>

              {/* Description */}
              <h4 style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '10px' }}>
                Description du poste
              </h4>
              <div
                style={{
                  color: 'var(--text-secondary)',
                  fontSize: '0.92rem',
                  lineHeight: 1.7,
                  whiteSpace: 'pre-line',
                  marginBottom: '24px',
                }}
              >
                {stripHtmlClient(selectedJob.description)}
              </div>

              {/* Skills */}
              {selectedJob.skills && selectedJob.skills.length > 0 && (
                <div>
                  <h4 style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '10px' }}>
                    Compétences & Mots-clés
                  </h4>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '30px' }}>
                    {selectedJob.skills.map((sk, i) => (
                      <span
                        key={i}
                        style={{
                          fontSize: '0.76rem',
                          padding: '4px 10px',
                          borderRadius: '8px',
                          background: 'rgba(180, 83, 9, 0.08)',
                          color: 'var(--cyan)',
                          border: '1px solid rgba(180, 83, 9, 0.2)',
                          fontWeight: 600,
                        }}
                      >
                        {sk}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Apply Bar — Dual Access (Direct official site + Nexus AI) */}
            <div
              style={{
                paddingTop: '20px',
                borderTop: '1px solid var(--border-default)',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              {/* If external URL exists: always provide direct official link */}
              {selectedJob.url && selectedJob.url.startsWith('http') ? (
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <a
                    href={selectedJob.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      flex: 1,
                      minWidth: '220px',
                      textAlign: 'center',
                      padding: '13px 20px',
                      borderRadius: '11px',
                      background: 'var(--text-primary)',
                      color: 'var(--bg-primary)',
                      fontSize: '0.88rem',
                      fontWeight: 700,
                      textDecoration: 'none',
                      boxShadow: 'var(--shadow-sm)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <span>Postuler sur le site officiel</span>
                    <span>&#8599;</span>
                  </a>

                  {currentUser ? (
                    <button
                      type="button"
                      onClick={() => setApplyJobTarget(selectedJob)}
                      style={{
                        padding: '13px 18px',
                        borderRadius: '11px',
                        background: 'var(--accent-soft)',
                        border: '1px solid var(--accent-warm)',
                        color: 'var(--accent-warm)',
                        fontSize: '0.86rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      <span>Candidater intelligemment</span>
                    </button>
                  ) : (
                    <Link
                      href="/analyze-cv"
                      style={{
                        padding: '13px 18px',
                        borderRadius: '11px',
                        background: 'var(--bg-tertiary)',
                        border: '1px solid var(--border-default)',
                        color: 'var(--text-primary)',
                        fontSize: '0.86rem',
                        fontWeight: 700,
                        textDecoration: 'none',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      <span>Tester mon CV sur ce poste</span>
                    </Link>
                  )}

                  <button
                    type="button"
                    onClick={(e) => toggleFavorite(selectedJob.id, e)}
                    style={{
                      padding: '13px 16px',
                      borderRadius: '11px',
                      border: '1px solid var(--border-default)',
                      background: 'var(--bg-secondary)',
                      color: favorites.includes(selectedJob.id) ? 'var(--accent-warm)' : 'var(--text-primary)',
                      fontSize: '0.86rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {favorites.includes(selectedJob.id) ? '★ Favori' : '☆ Enregistrer'}
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', gap: '10px' }}>
                  {currentUser ? (
                    <button
                      type="button"
                      onClick={() => setApplyJobTarget(selectedJob)}
                      style={{
                        flex: 1,
                        textAlign: 'center',
                        padding: '12px 24px',
                        borderRadius: '12px',
                        background: 'var(--text-primary)',
                        color: 'var(--bg-primary)',
                        fontSize: '0.92rem',
                        fontWeight: 800,
                        border: 'none',
                        cursor: 'pointer',
                        boxShadow: 'var(--shadow-sm)',
                      }}
                    >
                      Postuler avec mon profil (de A à Z) →
                    </button>
                  ) : (
                    <Link
                      href={`/login?redirect=${encodeURIComponent(`/jobs?highlight=${selectedJob.id}`)}`}
                      style={{
                        flex: 1,
                        textAlign: 'center',
                        padding: '12px 24px',
                        borderRadius: '12px',
                        background: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)',
                        color: '#030712',
                        fontSize: '0.92rem',
                        fontWeight: 900,
                        textDecoration: 'none',
                        boxShadow: '0 4px 15px rgba(180, 83, 9, 0.3)',
                      }}
                    >
                      🚀 Se connecter pour postuler en 1-Clic →
                    </Link>
                  )}

                  <button
                    onClick={(e) => toggleFavorite(selectedJob.id, e)}
                    style={{
                      padding: '12px 18px',
                      borderRadius: '12px',
                      border: '1px solid var(--border-default)',
                      background: 'var(--bg-tertiary)',
                      color: favorites.includes(selectedJob.id) ? '#F59E0B' : 'var(--text-primary)',
                      fontSize: '0.9rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {favorites.includes(selectedJob.id) ? '★ Favori' : '☆ Enregistrer'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* A-to-Z Intelligent Job Application Modal (Zero redirect to /candidate!) */}
      <JobApplyModal
        isOpen={Boolean(applyJobTarget)}
        onClose={() => setApplyJobTarget(null)}
        job={applyJobTarget}
        candidateUser={currentUser}
        candidateProfile={candidateProfile}
        candidateSkills={candidateSkills}
        onSuccess={() => {
          setApplyJobTarget(null)
        }}
      />

      {/* Floating Career Assistant */}
      <NexusAIChat mode="candidate_coach" candidateName={currentUser?.firstName} />
    </div>
  )
}
