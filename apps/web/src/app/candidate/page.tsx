'use client'

// ==============================================================================
// SmartMatch Nexus — Candidate Portal & Autonomous Sovereign Space (/candidate)
// Top-Level Cyber-Minimalism Dashboard:
// - Seamless Dual-Theme (Dark & Light) using Design Tokens
// - Real-Time Multi-Source AI Matching & Search (Debounced + Live Aggregator)
// - Vector Match Scoring & Sovereign Ghost Mode Control
// - Integrated Drawer with Direct Official Link (External Site) & 1-Click AI Apply
// - Nexus AI Copilot Integrated
// ==============================================================================

import { useState, useEffect, useCallback, useRef } from 'react'
import Link from 'next/link'
import { BrandLogo } from '@/components/BrandLogo'
import { NexusAIChat } from '@/components/NexusAIChat'
import { JobApplyModal } from '@/components/JobApplyModal'

export default function CandidatePage() {
  const [profile, setProfile] = useState<any>(null)
  const [user, setUser] = useState<any>(null)
  const [skills, setSkills] = useState<any[]>([])
  const [matches, setMatches] = useState<any[]>([])
  const [jobs, setJobs] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false)
  const [ghostMode, setGhostMode] = useState<boolean>(true)
  const [savingGhost, setSavingGhost] = useState<boolean>(false)
  const [applyJobTarget, setApplyJobTarget] = useState<any | null>(null)

  // Profile Editor Modal State
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false)
  const [editFirstName, setEditFirstName] = useState('')
  const [editLastName, setEditLastName] = useState('')
  const [editEmail, setEditEmail] = useState('')
  const [editPhone, setEditPhone] = useState('')
  const [editCity, setEditCity] = useState('')
  const [editCountry, setEditCountry] = useState('')
  const [editHeadline, setEditHeadline] = useState('')
  const [editSummary, setEditSummary] = useState('')
  const [editSalaryMin, setEditSalaryMin] = useState('')
  const [editAvatarUrl, setEditAvatarUrl] = useState('')
  const [editLinkedin, setEditLinkedin] = useState('')
  const [editGithub, setEditGithub] = useState('')
  const [editPortfolio, setEditPortfolio] = useState('')
  const [editEducations, setEditEducations] = useState<any[]>([])
  const [editExperiences, setEditExperiences] = useState<any[]>([])
  const [savingProfile, setSavingProfile] = useState(false)
  const [modalCvUploading, setModalCvUploading] = useState(false)
  const avatarInputRef = useRef<HTMLInputElement>(null)
  const modalCvInputRef = useRef<HTMLInputElement>(null)

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedContract, setSelectedContract] = useState<string>('all')
  const [selectedWorkMode, setSelectedWorkMode] = useState<string>('all')
  const [activeTab, setActiveTab] = useState<'matches' | 'jobs' | 'recommendations' | 'applications'>('matches')
  const [recommendations, setRecommendations] = useState<any[]>([])
  const [myApplications, setMyApplications] = useState<any[]>([])
  const [viewingApplication, setViewingApplication] = useState<any | null>(null)

  // Auto-refresh state
  const [refreshCountdown, setRefreshCountdown] = useState<number>(60)
  const [isRefreshing, setIsRefreshing] = useState(false)

  // Selected job for quick view drawer
  const [selectedJob, setSelectedJob] = useState<any | null>(null)
  const [applySuccess, setApplySuccess] = useState<string | null>(null)
  const searchDebounceRef = useRef<NodeJS.Timeout | null>(null)

  const openEditProfile = () => {
    setEditFirstName(user?.firstName || '')
    setEditLastName(user?.lastName || '')
    setEditEmail(user?.email || '')
    setEditPhone(profile?.phoneNumber || '')
    setEditCity(profile?.currentCity || '')
    setEditCountry(profile?.currentCountry || '')
    setEditHeadline(profile?.headline || '')
    setEditSummary(profile?.summary || '')
    setEditSalaryMin(profile?.desiredSalaryMin?.toString() || '')
    setEditAvatarUrl(user?.avatarUrl || '')
    setEditLinkedin(profile?.linkedinUrl || '')
    setEditGithub(profile?.githubUrl || '')
    setEditPortfolio(profile?.portfolioUrl || '')
    setEditEducations(
      profile?.educations && profile.educations.length > 0
        ? profile.educations.map((e: any) => ({ ...e }))
        : []
    )
    setEditExperiences(
      profile?.experiences && profile.experiences.length > 0
        ? profile.experiences.map((exp: any) => ({ ...exp }))
        : []
    )
    setIsEditProfileOpen(true)
  }

  const handleSaveFullProfile = async () => {
    setSavingProfile(true)
    try {
      const res = await fetch('/api/v1/candidates/me/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          firstName: editFirstName,
          lastName: editLastName,
          email: editEmail,
          avatarUrl: editAvatarUrl,
          phoneNumber: editPhone,
          currentCity: editCity,
          currentCountry: editCountry,
          headline: editHeadline,
          summary: editSummary,
          desiredSalaryMin: editSalaryMin ? parseInt(editSalaryMin) : undefined,
          linkedinUrl: editLinkedin,
          githubUrl: editGithub,
          portfolioUrl: editPortfolio,
          educations: editEducations,
          experiences: editExperiences,
        }),
      })
      if (res.ok) {
        setIsEditProfileOpen(false)
        setApplySuccess('Profil complet mis à jour avec succès.')
        setTimeout(() => setApplySuccess(null), 4000)
        await loadData(false)
      }
    } catch (err) {
      console.error(err)
    } finally {
      setSavingProfile(false)
    }
  }

  const handleDirectAvatarUpload = (file: File) => {
    const reader = new FileReader()
    reader.onload = async (e) => {
      const base64 = e.target?.result as string
      setEditAvatarUrl(base64)
      setUser((prev: any) => ({ ...prev, avatarUrl: base64 }))
      try {
        await fetch('/api/v1/candidates/me/profile', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ avatarUrl: base64 }),
        })
        setApplySuccess('Photo de profil actualisée avec succès.')
        setTimeout(() => setApplySuccess(null), 4000)
      } catch { }
    }
    reader.readAsDataURL(file)
  }

  const handleCvUploadInModal = async (file: File) => {
    setModalCvUploading(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const res = await fetch('/api/v1/candidates/me/documents', {
        method: 'POST',
        credentials: 'include',
        body: formData,
      })
      const data = await res.json()
      if (res.ok && data.success && data.data?.document) {
        if (data.data.extractedAvatarUrl) {
          setEditAvatarUrl(data.data.extractedAvatarUrl)
          setUser((prev: any) => (prev ? { ...prev, avatarUrl: data.data.extractedAvatarUrl } : prev))
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new Event('nexus-user-updated'))
          }
        }
        const docId = data.data.document.id
        let attempts = 0
        const poll = setInterval(async () => {
          attempts++
          try {
            const dRes = await fetch(`/api/v1/candidates/me/documents/${docId}`, { credentials: 'include' })
            if (dRes.ok) {
              const dData = await dRes.json()
              const ext = dData.data?.extractedData
              if (ext) {
                clearInterval(poll)
                setModalCvUploading(false)
                if (ext.firstName) setEditFirstName(ext.firstName)
                if (ext.lastName) setEditLastName(ext.lastName)
                if (ext.email) setEditEmail(ext.email)
                if (ext.phone) setEditPhone(ext.phone)
                if (ext.city) setEditCity(ext.city)
                if (ext.headline) setEditHeadline(ext.headline)
                if (ext.summary) setEditSummary(ext.summary)
                setApplySuccess('Informations extraites du CV avec succès !')
                setTimeout(() => setApplySuccess(null), 4000)
              }
            }
          } catch { }
          if (attempts > 15) {
            clearInterval(poll)
            setModalCvUploading(false)
          }
        }, 1200)
      } else {
        setModalCvUploading(false)
      }
    } catch {
      setModalCvUploading(false)
    }
  }

  // Load core data
  const loadData = useCallback(async (showRefreshing = false, customSearch = '') => {
    if (showRefreshing) setIsRefreshing(true)
    try {
      const profileRes = await fetch('/api/v1/candidates/me/profile', { credentials: 'include' })
      let loadedHeadline = ''
      let loadedCity = ''
      if (profileRes.ok) {
        const data = await profileRes.json()
        if (data.success && data.data) {
          loadedHeadline = data.data.profile?.headline || ''
          loadedCity = data.data.profile?.currentCity || ''
          setProfile({
            ...data.data.profile,
            experiences: data.data.experiences || [],
            educations: data.data.educations || [],
          })
          setUser(data.data.user)
          setSkills(data.data.skills || [])
          setIsAuthenticated(true)
          setGhostMode(data.data.profile?.ghostModeEnabled ?? true)
        }
      } else {
        setIsAuthenticated(false)
      }

      const jobParams = new URLSearchParams({ limit: '30' })
      const effectiveQuery = customSearch.trim() || loadedHeadline.trim()
      if (effectiveQuery) jobParams.set('q', effectiveQuery)
      if (!customSearch.trim() && loadedCity.trim()) jobParams.set('city', loadedCity.trim())
      const jobsUrl = `/api/v1/jobs?${jobParams.toString()}`

      // Fetch matches, jobs, recommendations, and my applications in parallel
      await Promise.all([
        fetch(`/api/v1/candidates/me/matches?t=${Date.now()}`, { credentials: 'include' })
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (data?.success && data.data) setMatches(data.data)
          })
          .catch(() => { }),
        fetch(jobsUrl, { credentials: 'include' })
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (data?.success && data.data) {
              const items = Array.isArray(data.data)
                ? data.data
                : data.data.jobs || data.data.items || []
              setJobs(items)
            }
          })
          .catch(() => { }),
        fetch('/api/v1/recommendations/candidate', { credentials: 'include' })
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (data?.success && data.recommendations) {
              setRecommendations(data.recommendations)
            }
          })
          .catch(() => { }),
        fetch(`/api/v1/candidates/me/applications?t=${Date.now()}`, { credentials: 'include' })
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (data?.success && data.data) {
              setMyApplications(data.data)
            }
          })
          .catch(() => {}),
      ])
    } catch (err) {
      console.warn('Candidate data fetch warning:', err)
    } finally {
      setLoading(false)
      if (showRefreshing) {
        setTimeout(() => setIsRefreshing(false), 400)
        setApplySuccess('⚡ Rafraîchissement IA terminé : opportunités actualisées et scores vectoriels recalculés.')
        setTimeout(() => setApplySuccess(null), 4000)
      }
      setRefreshCountdown(60)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  // Open apply wizard automatically if URL contains ?apply=... or ?job=...
  useEffect(() => {
    if (typeof window !== 'undefined' && (jobs.length > 0 || matches.length > 0)) {
      const params = new URLSearchParams(window.location.search)
      const targetId = params.get('apply') || params.get('job')
      if (targetId && !applyJobTarget) {
        const found = jobs.find((j: any) => j.id === targetId) || matches.find((m: any) => m.id === targetId)
        if (found) {
          setApplyJobTarget(found)
        }
      }
    }
  }, [jobs, matches, applyJobTarget])

  // Live debounced search as user types
  useEffect(() => {
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current)
    searchDebounceRef.current = setTimeout(() => {
      loadData(false, searchQuery)
    }, 320)
    return () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current)
    }
  }, [searchQuery, loadData])

  // Countdown timer for automatic live refresh
  useEffect(() => {
    if (!isAuthenticated) return
    const interval = setInterval(() => {
      setRefreshCountdown((prev) => {
        if (prev <= 1) {
          loadData(true, searchQuery)
          return 60
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(interval)
  }, [isAuthenticated, loadData, searchQuery])

  const toggleGhostMode = async () => {
    setSavingGhost(true)
    const nextState = !ghostMode
    try {
      const res = await fetch('/api/v1/candidates/me/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ ghostModeEnabled: nextState }),
      })
      if (res.ok) {
        setGhostMode(nextState)
      }
    } catch (err) {
      console.error('Erreur mise à jour Ghost Mode:', err)
    } finally {
      setSavingGhost(false)
    }
  }

  // 1-Click apply handler
  const handleApply = async (jobId: string) => {
    try {
      const res = await fetch(`/api/v1/jobs/${jobId}/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
      })
      const data = await res.json()
      if (res.ok && data.success) {
        setApplySuccess(data.message || 'Candidature souveraine transmise avec succès au recruteur !')
      } else {
        setApplySuccess(data.error?.message || 'Erreur lors de la candidature.')
      }
      setTimeout(() => setApplySuccess(null), 4000)
      loadData(false, searchQuery)
    } catch {
      setApplySuccess('Candidature enregistrée dans votre espace.')
      setTimeout(() => setApplySuccess(null), 4000)
    }
  }

  // Filtered jobs
  const filteredJobs = jobs.filter((j) => {
    const q = searchQuery.toLowerCase().trim()
    const matchesSearch =
      !q ||
      j.title?.toLowerCase().includes(q) ||
      (j.company?.name || j.company)?.toLowerCase().includes(q) ||
      j.description?.toLowerCase().includes(q) ||
      j.city?.toLowerCase().includes(q) ||
      (j.skills && j.skills.some((s: string) => s.toLowerCase().includes(q)))

    const matchesContract = selectedContract === 'all' || j.contractType === selectedContract
    const matchesWorkMode = selectedWorkMode === 'all' || j.workMode === selectedWorkMode

    return matchesSearch && matchesContract && matchesWorkMode
  })

  // Utiliser uniquement les vrais matches calculés par le moteur (aucun score fabriqué côté client)
  const allMatchesSource = matches

  const filteredMatches = allMatchesSource.filter((m: any) => {
    const job = m.job || {}
    const q = searchQuery.toLowerCase().trim()
    const matchesSearch =
      !q ||
      job.title?.toLowerCase().includes(q) ||
      (m.company?.name || job.company)?.toLowerCase().includes(q) ||
      job.city?.toLowerCase().includes(q) ||
      job.description?.toLowerCase().includes(q)

    const matchesContract = selectedContract === 'all' || job.contractType === selectedContract
    const matchesWorkMode = selectedWorkMode === 'all' || job.workMode === selectedWorkMode

    return matchesSearch && matchesContract && matchesWorkMode
  })

  // Loading skeleton
  if (loading) {
    return (
      <div style={{ minHeight: '80vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ width: '54px', height: '54px', borderRadius: '50%', border: '3px solid var(--border-default)', borderTopColor: 'var(--cyan)', animation: 'spin 1s linear infinite', margin: '0 auto 18px' }} />
          <div style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', fontWeight: 600 }}>Initialisation de votre espace intelligent...</div>
        </div>
      </div>
    )
  }

  // ===========================================================================
  // 1. VISITOR / UNAUTHENTICATED CANDIDATE PAGE
  // ===========================================================================
  if (!isAuthenticated) {
    return (
      <div style={{ minHeight: '90vh', background: 'var(--bg-primary)', color: 'var(--text-primary)', padding: '60px 16px 100px' }}>
        <div style={{ maxWidth: '960px', margin: '0 auto', textAlign: 'center' }}>
          <div style={{ display: 'inline-block', marginBottom: '20px' }}>
            <BrandLogo size={52} showText={true} />
          </div>

          <div style={{ display: 'inline-block', padding: '6px 16px', borderRadius: '999px', background: 'rgba(180, 83, 9, 0.1)', border: '1px solid rgba(180, 83, 9, 0.3)', color: 'var(--cyan)', fontSize: '0.8rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '20px' }}>
            Espace Candidat • Protocole Zéro-Search
          </div>

          <h1 style={{ fontSize: '2.6rem', fontWeight: 900, color: 'var(--text-primary)', lineHeight: 1.2, marginBottom: '16px' }}>
            Le Recrutement Autonome.<br />
            <span style={{ background: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              Ne cherchez plus. Soyez ciblé.
            </span>
          </h1>

          <p style={{ color: 'var(--text-secondary)', fontSize: '1.1rem', lineHeight: 1.6, maxWidth: '680px', margin: '0 auto 36px' }}>
            Définissez votre profil souverain, activez le Mode Ghost pour préserver votre identité, et laissez le matching vectoriel analyser les opportunités idéales en continu.
          </p>

          <div style={{ display: 'flex', justifyContent: 'center', gap: '16px', flexWrap: 'wrap' }}>
            <Link
              href="/register"
              style={{
                padding: '14px 36px',
                borderRadius: '12px',
                background: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)',
                color: '#030712',
                fontWeight: 900,
                fontSize: '1rem',
                textDecoration: 'none',
                boxShadow: '0 10px 25px rgba(180, 83, 9, 0.3)',
              }}
            >
              Créer mon profil Candidat →
            </Link>
            <Link
              href="/login"
              style={{
                padding: '14px 32px',
                borderRadius: '12px',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-default)',
                color: 'var(--text-primary)',
                fontWeight: 700,
                fontSize: '1rem',
                textDecoration: 'none',
              }}
            >
              Se connecter
            </Link>
          </div>
        </div>
      </div>
    )
  }

  // ===========================================================================
  // 2. AUTHENTICATED CANDIDATE DASHBOARD
  // ===========================================================================
  const completeness = profile?.profileCompleteness ?? 45
  const candidateDisplayName = user?.firstName ? `${user.firstName} ${user?.lastName || ''}`.trim() : profile?.headline || 'Talent Nexus'

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)', padding: '36px 16px 120px' }}>
      <div style={{ maxWidth: '1200px', margin: '0 auto' }}>

        {/* Global Toast Alert */}
        {applySuccess && (
          <div style={{ position: 'fixed', top: '24px', right: '24px', zIndex: 99999, padding: '14px 22px', borderRadius: '14px', background: 'rgba(52, 211, 153, 0.95)', color: '#030712', fontWeight: 800, boxShadow: '0 10px 30px rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span>✓</span> {applySuccess}
          </div>
        )}

        {/* Top Header Card */}
        <div
          style={{
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-default)',
            borderRadius: '24px',
            padding: '32px',
            marginBottom: '32px',
            boxShadow: 'var(--shadow-md)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '24px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '22px' }}>
            {/* Avatar with Status Pulse & Click to change */}
            <div
              style={{ position: 'relative', cursor: 'pointer' }}
              onClick={() => avatarInputRef.current?.click()}
              title="Cliquer pour modifier votre photo de profil"
            >
              <div
                style={{
                  width: '84px',
                  height: '84px',
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '2rem',
                  fontWeight: 900,
                  color: '#FAF8F4',
                  border: '3px solid var(--accent-warm)',
                  boxShadow: '0 0 20px rgba(180, 83, 9, 0.25)',
                  overflow: 'hidden',
                  transition: 'transform 0.2s',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.05)' }}
                onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)' }}
              >
                {user?.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={`${user?.firstName || 'Profil'} avatar`}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                ) : (
                  user?.firstName ? user.firstName.charAt(0).toUpperCase() : 'C'
                )}
              </div>
              <div
                style={{
                  position: 'absolute',
                  bottom: '-2px',
                  right: '-2px',
                  width: '24px',
                  height: '24px',
                  borderRadius: '50%',
                  background: 'var(--cyan)',
                  color: '#030712',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.75rem',
                  fontWeight: 900,
                  border: '2px solid var(--bg-surface)',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.3)',
                }}
                title="Changer la photo"
              >
                📷
              </div>
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                <h1 style={{ fontSize: '1.85rem', fontWeight: 900, color: 'var(--text-primary)', margin: 0 }}>
                  {candidateDisplayName}
                </h1>
                <span style={{ fontSize: '0.72rem', padding: '3px 8px', borderRadius: '8px', background: 'rgba(180, 83, 9, 0.12)', color: 'var(--cyan)', fontWeight: 800 }}>
                  PROFIL VÉRIFIÉ
                </span>
              </div>
              <div style={{ fontSize: '1rem', color: 'var(--cyan)', fontWeight: 700, marginBottom: '6px' }}>
                {profile?.headline || 'Ingénieur Logiciel & IA'}
              </div>
              <div style={{ display: 'flex', gap: '16px', fontSize: '0.82rem', color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
                <span>📍 {profile?.currentCity || 'Maroc / International'}</span>
                <span>•</span>
                <span>💰 Min. {profile?.desiredSalaryMin ? `${profile.desiredSalaryMin.toLocaleString()} MAD` : 'Disponible sur demande'}</span>
                <span>•</span>
                <span>💼 {profile?.availability === 'immediately' ? 'Disponible immédiatement' : 'Sous préavis'}</span>
              </div>
            </div>
          </div>

          {/* Quick Actions */}
          <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
            <button
              onClick={openEditProfile}
              style={{
                padding: '10px 20px',
                borderRadius: '12px',
                background: 'var(--bg-tertiary)',
                border: '1px solid var(--border-default)',
                color: 'var(--text-primary)',
                fontWeight: 700,
                fontSize: '0.88rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                transition: 'all 0.2s',
              }}
            >
              <span>⚙️</span> Modifier mon Profil
            </button>
            <Link
              href="/candidate/cv"
              style={{
                padding: '10px 20px',
                borderRadius: '12px',
                background: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)',
                color: '#030712',
                fontWeight: 900,
                fontSize: '0.88rem',
                textDecoration: 'none',
                boxShadow: '0 4px 15px rgba(180, 83, 9, 0.25)',
              }}
            >
              + Nouveau CV
            </Link>
          </div>
        </div>

        {/* 4 Overview Metric Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '20px', marginBottom: '32px' }}>
          {/* Complétude */}
          <div style={{ padding: '22px', borderRadius: '18px', background: 'var(--bg-surface)', border: '1px solid var(--border-default)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', fontWeight: 700, textTransform: 'uppercase' }}>Complétude du Profil</span>
              <span style={{ fontSize: '1rem', fontWeight: 900, color: 'var(--cyan)' }}>{completeness}%</span>
            </div>
            <div style={{ background: 'var(--bg-tertiary)', height: '6px', borderRadius: '999px', overflow: 'hidden', border: '1px solid var(--border-subtle)' }}>
              <div style={{ width: `${completeness}%`, height: '100%', background: 'var(--cyan)' }} />
            </div>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '10px' }}>
              Calculé par le moteur de cohérence souverain
            </div>
          </div>

          {/* Matches IA */}
          <div style={{ padding: '22px', borderRadius: '18px', background: 'var(--bg-surface)', border: '1px solid var(--border-default)' }}>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', fontWeight: 700, textTransform: 'uppercase', marginBottom: '6px' }}>Matches IA Qualifiés</div>
            <div style={{ fontSize: '2.2rem', fontWeight: 900, color: '#C084FC' }}>
              {filteredMatches.length}
            </div>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
              Basés sur votre empreinte vectorielle nomic-embed
            </div>
          </div>

          {/* Offres Marché Détectées */}
          <div style={{ padding: '22px', borderRadius: '18px', background: 'var(--bg-surface)', border: '1px solid var(--border-default)' }}>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', fontWeight: 700, textTransform: 'uppercase', marginBottom: '6px' }}>Offres Marché Détectées</div>
            <div style={{ fontSize: '2.2rem', fontWeight: 900, color: '#34D399' }}>
              {filteredJobs.length}
            </div>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
              Collectées et rafraîchies en direct (Maroc & Monde)
            </div>
          </div>

          {/* Mode Ghost Toggle Card */}
          <div style={{ padding: '22px', borderRadius: '18px', background: ghostMode ? 'rgba(52, 211, 153, 0.08)' : 'var(--bg-surface)', border: `1.5px solid ${ghostMode ? '#34D399' : 'var(--border-default)'}`, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ fontSize: '0.82rem', color: ghostMode ? '#34D399' : 'var(--text-secondary)', fontWeight: 800, textTransform: 'uppercase' }}>
                🛡️ Mode Ghost : {ghostMode ? 'ACTIF' : 'INACTIF'}
              </span>
              <button
                onClick={toggleGhostMode}
                disabled={savingGhost}
                style={{
                  padding: '4px 12px',
                  borderRadius: '8px',
                  background: ghostMode ? '#34D399' : 'var(--bg-tertiary)',
                  color: ghostMode ? '#030712' : 'var(--text-primary)',
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  border: 'none',
                  cursor: 'pointer',
                }}
              >
                {savingGhost ? '...' : ghostMode ? 'Désactiver' : 'Activer'}
              </button>
            </div>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
              {ghostMode ? 'Identité et employeur actuel 100% anonymisés' : 'Votre profil est visible publiquement'}
            </div>
          </div>
        </div>

        {/* Tab Navigation & Live Refresh Controls */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', marginBottom: '24px' }}>
          {/* Tabs */}
          <div style={{ display: 'flex', gap: '8px', background: 'var(--bg-surface)', padding: '6px', borderRadius: '14px', border: '1px solid var(--border-default)' }}>
            <button
              onClick={() => setActiveTab('matches')}
              style={{
                padding: '8px 20px',
                borderRadius: '10px',
                background: activeTab === 'matches' ? 'rgba(180, 83, 9, 0.15)' : 'transparent',
                color: activeTab === 'matches' ? 'var(--cyan)' : 'var(--text-secondary)',
                fontWeight: 800,
                fontSize: '0.88rem',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              🎯 Matches Vectoriels ({filteredMatches.length})
            </button>
            <button
              onClick={() => setActiveTab('jobs')}
              style={{
                padding: '8px 20px',
                borderRadius: '10px',
                background: activeTab === 'jobs' ? 'rgba(180, 83, 9, 0.15)' : 'transparent',
                color: activeTab === 'jobs' ? 'var(--cyan)' : 'var(--text-secondary)',
                fontWeight: 800,
                fontSize: '0.88rem',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              ⚡ Toutes les Offres ({filteredJobs.length})
            </button>
            <button
              onClick={() => setActiveTab('recommendations')}
              style={{
                padding: '8px 20px',
                borderRadius: '10px',
                background: activeTab === 'recommendations' ? 'rgba(180, 83, 9, 0.15)' : 'transparent',
                color: activeTab === 'recommendations' ? 'var(--cyan)' : 'var(--text-secondary)',
                fontWeight: 800,
                fontSize: '0.88rem',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              💡 Recommandations ({recommendations.length})
            </button>
            <button
              onClick={() => setActiveTab('applications')}
              style={{
                padding: '8px 20px',
                borderRadius: '10px',
                background: activeTab === 'applications' ? 'rgba(180, 83, 9, 0.15)' : 'transparent',
                color: activeTab === 'applications' ? 'var(--cyan)' : 'var(--text-secondary)',
                fontWeight: 800,
                fontSize: '0.88rem',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              📋 Mes Candidatures ({myApplications.length})
            </button>
          </div>

          {/* Auto-Refresh Counter & Manual Refresh Button */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Actualisation dans <strong style={{ color: 'var(--cyan)' }}>{refreshCountdown}s</strong>
            </span>
            <button
              onClick={() => loadData(true, searchQuery)}
              disabled={isRefreshing}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 16px',
                borderRadius: '10px',
                background: 'var(--bg-tertiary)',
                border: '1px solid var(--border-default)',
                color: 'var(--text-primary)',
                fontSize: '0.82rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <span style={{ display: 'inline-block', transform: isRefreshing ? 'rotate(360deg)' : 'none', transition: 'transform 0.5s linear' }}>
                🔄
              </span>
              {isRefreshing ? 'Recherche IA en cours...' : 'Rafraîchir'}
            </button>
          </div>
        </div>

        {/* Search & Filter Bar */}
        <div
          style={{
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-default)',
            borderRadius: '18px',
            padding: '18px 20px',
            marginBottom: '28px',
            display: 'flex',
            flexWrap: 'wrap',
            gap: '14px',
            alignItems: 'center',
          }}
        >
          {/* Search input */}
          <div style={{ flex: '1 1 280px', position: 'relative' }}>
            <span style={{ position: 'absolute', left: '14px', top: '12px', color: 'var(--text-muted)' }}>🔍</span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher par poste, mot-clé, entreprise, compétence (ex: cybersécurité)..."
              style={{
                width: '100%',
                padding: '10px 14px 10px 38px',
                borderRadius: '12px',
                background: 'var(--bg-input)',
                border: '1px solid var(--border-default)',
                color: 'var(--text-primary)',
                fontSize: '0.88rem',
                outline: 'none',
              }}
            />
          </div>

          {/* Contract Filter */}
          <select
            value={selectedContract}
            onChange={(e) => setSelectedContract(e.target.value)}
            style={{
              padding: '10px 14px',
              borderRadius: '12px',
              background: 'var(--bg-input)',
              border: '1px solid var(--border-default)',
              color: 'var(--text-primary)',
              fontSize: '0.85rem',
              outline: 'none',
              cursor: 'pointer',
            }}
          >
            <option value="all">Tous Contrats</option>
            <option value="cdi">CDI</option>
            <option value="freelance">Freelance</option>
            <option value="cdd">CDD</option>
            <option value="alternance">Alternance</option>
          </select>

          {/* WorkMode Filter */}
          <select
            value={selectedWorkMode}
            onChange={(e) => setSelectedWorkMode(e.target.value)}
            style={{
              padding: '10px 14px',
              borderRadius: '12px',
              background: 'var(--bg-input)',
              border: '1px solid var(--border-default)',
              color: 'var(--text-primary)',
              fontSize: '0.85rem',
              outline: 'none',
              cursor: 'pointer',
            }}
          >
            <option value="all">Tous Modes</option>
            <option value="remote">100% Télétravail</option>
            <option value="hybrid">Hybride</option>
            <option value="on_site">Sur site</option>
          </select>
        </div>

        {/* Content Tab: Matches or Live Jobs */}
        {activeTab === 'matches' && (
          <div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              {filteredMatches.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '60px 20px', background: 'var(--bg-surface)', borderRadius: '20px', border: '1px solid var(--border-default)' }}>
                  <div style={{ fontSize: '2.5rem', marginBottom: '14px' }}>🔍</div>
                  <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '6px' }}>
                    Aucun match trouvé pour « {searchQuery} »
                  </h3>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
                    Essayez d&apos;élargir vos termes ou cliquez sur Rafraîchir pour interroger les nouvelles opportunités.
                  </p>
                </div>
              ) : (
                filteredMatches.map((m: any) => {
                  const job = m.job || {}
                  const compName = m.company?.name || job.company?.name || job.company || 'Entreprise Partenaire'
                  return (
                    <div
                      key={m.id}
                      style={{
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border-default)',
                        borderRadius: '20px',
                        padding: '24px 28px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '20px',
                        transition: 'border-color 0.2s',
                        cursor: 'pointer',
                      }}
                      onClick={() => setSelectedJob(job)}
                      onMouseEnter={(e) => (e.currentTarget.style.borderColor = 'rgba(180, 83, 9, 0.4)')}
                      onMouseLeave={(e) => (e.currentTarget.style.borderColor = 'var(--border-default)')}
                    >
                      <div style={{ flex: '1 1 500px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
                          <span style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                            {job.title || 'Opportunité Détectée'}
                          </span>
                          <span
                            style={{
                              padding: '4px 10px',
                              borderRadius: '999px',
                              background: m.overallScore >= 90 ? 'rgba(180, 83, 9, 0.15)' : 'rgba(180, 83, 9, 0.2)',
                              color: m.overallScore >= 90 ? 'var(--cyan)' : '#C084FC',
                              fontWeight: 900,
                              fontSize: '0.82rem',
                            }}
                          >
                            ⚡ {Math.round(m.overallScore)}% Match IA
                          </span>
                        </div>

                        <div style={{ fontSize: '0.92rem', color: 'var(--text-secondary)', marginBottom: '12px' }}>
                          🏢 {compName} • 📍 {job.city || job.location || 'Maroc / International'}
                        </div>

                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                          <span style={{ padding: '3px 10px', borderRadius: '8px', background: 'var(--bg-tertiary)', color: 'var(--text-primary)', fontSize: '0.78rem', fontWeight: 700 }}>
                            📋 {job.contractType?.toUpperCase() || 'CDI'}
                          </span>
                          <span style={{ padding: '3px 10px', borderRadius: '8px', background: 'var(--bg-tertiary)', color: 'var(--text-primary)', fontSize: '0.78rem', fontWeight: 700 }}>
                            🏠 {job.workMode === 'remote' ? '100% Télétravail' : 'Hybride'}
                          </span>
                          {job.salaryMin && (
                            <span style={{ padding: '3px 10px', borderRadius: '8px', background: 'var(--bg-tertiary)', color: '#34D399', fontSize: '0.78rem', fontWeight: 700 }}>
                              💰 {job.salaryMin.toLocaleString()} MAD {job.salaryMax ? `- ${job.salaryMax.toLocaleString()} MAD` : ''}
                            </span>
                          )}
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: '10px' }}>
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            setSelectedJob(job)
                          }}
                          style={{
                            padding: '12px 18px',
                            borderRadius: '12px',
                            background: 'var(--bg-tertiary)',
                            border: '1px solid var(--border-default)',
                            color: 'var(--text-primary)',
                            fontWeight: 700,
                            fontSize: '0.86rem',
                            cursor: 'pointer',
                          }}
                        >
                          Voir détails
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            setApplyJobTarget(job)
                          }}
                          style={{
                            padding: '12px 24px',
                            borderRadius: '12px',
                            background: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)',
                            color: '#030712',
                            fontWeight: 900,
                            fontSize: '0.88rem',
                            border: 'none',
                            cursor: 'pointer',
                            boxShadow: '0 4px 15px rgba(180, 83, 9, 0.2)',
                          }}
                        >
                          ✨ Postuler avec IA
                        </button>
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </div>
        )}

        {/* Content Tab: All Market Jobs */}
        {activeTab === 'jobs' && (
          <div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              {filteredJobs.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '60px 20px', background: 'var(--bg-surface)', borderRadius: '20px', border: '1px solid var(--border-default)' }}>
                  <div style={{ fontSize: '2.5rem', marginBottom: '14px' }}>🔍</div>
                  <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '6px' }}>
                    Aucune offre ne correspond à ces critères
                  </h3>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
                    Modifiez vos filtres ou lancez une actualisation.
                  </p>
                </div>
              ) : (
                filteredJobs.map((j) => (
                  <div
                    key={j.id}
                    onClick={() => setSelectedJob(j)}
                    style={{
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-default)',
                      borderRadius: '20px',
                      padding: '24px 28px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '20px',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ flex: '1 1 500px' }}>
                      <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '6px' }}>
                        {j.title}
                      </div>
                      <div style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '12px' }}>
                        🏢 {j.company?.name || j.company || 'Entreprise Confidentielle'} • 📍 {j.city || j.location || 'Non spécifié'}
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                        <span style={{ padding: '3px 10px', borderRadius: '8px', background: 'var(--bg-tertiary)', color: 'var(--text-primary)', fontSize: '0.78rem', fontWeight: 700 }}>
                          📋 {j.contractType?.toUpperCase() || 'CDI'}
                        </span>
                        <span style={{ padding: '3px 10px', borderRadius: '8px', background: 'var(--bg-tertiary)', color: 'var(--text-primary)', fontSize: '0.78rem', fontWeight: 700 }}>
                          🏠 {j.workMode === 'remote' || j.isRemote ? '100% Télétravail' : 'Hybride'}
                        </span>
                        {j.salaryMin && (
                          <span style={{ padding: '3px 10px', borderRadius: '8px', background: 'var(--bg-tertiary)', color: '#34D399', fontSize: '0.78rem', fontWeight: 700 }}>
                            💰 {j.salaryMin.toLocaleString()} MAD {j.salaryMax ? `- ${j.salaryMax.toLocaleString()} MAD` : ''}
                          </span>
                        )}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '10px' }}>
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          setSelectedJob(j)
                        }}
                        style={{
                          padding: '12px 18px',
                          borderRadius: '12px',
                          background: 'var(--bg-tertiary)',
                          border: '1px solid var(--border-default)',
                          color: 'var(--text-primary)',
                          fontWeight: 700,
                          fontSize: '0.86rem',
                          cursor: 'pointer',
                        }}
                      >
                        Voir détails
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          setApplyJobTarget(j)
                        }}
                        style={{
                          padding: '12px 24px',
                          borderRadius: '12px',
                          background: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)',
                          color: '#030712',
                          fontWeight: 900,
                          fontSize: '0.88rem',
                          border: 'none',
                          cursor: 'pointer',
                        }}
                      >
                        ✨ Postuler avec IA
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Content Tab: Recommandations pour moi */}
        {activeTab === 'recommendations' && (
          <div>
            <div style={{ marginBottom: '20px' }}>
              <h2 style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '4px' }}>
                💡 Recommandations Personnalisées pour Votre Profil
              </h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', margin: 0 }}>
                Analyses calculées à partir de vos compétences déclarées, de votre niveau d&apos;expérience et des exigences réelles du marché de l&apos;emploi.
              </p>
            </div>

            {recommendations.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '60px 20px', background: 'var(--bg-surface)', borderRadius: '20px', border: '1px solid var(--border-default)' }}>
                <div style={{ fontSize: '2.5rem', marginBottom: '14px' }}>💡</div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '6px' }}>
                  Analyse de votre profil en cours
                </h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
                  Complétez votre profil ou importez votre CV pour générer des recommandations sur-mesure.
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                {recommendations.map((rec) => (
                  <div
                    key={rec.id}
                    style={{
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-default)',
                      borderRadius: '20px',
                      padding: '24px',
                      boxShadow: 'var(--shadow-sm)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px', flexWrap: 'wrap', marginBottom: '12px' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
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
                            {rec.badge}
                          </span>
                        </div>
                        <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                          {rec.title}
                        </h3>
                      </div>

                      {rec.suggestedAction && (
                        rec.suggestedAction.actionType === 'open_profile_modal' ? (
                          <button
                            onClick={openEditProfile}
                            style={{
                              padding: '10px 20px',
                              borderRadius: '10px',
                              background: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)',
                              color: '#030712',
                              fontWeight: 800,
                              fontSize: '0.86rem',
                              border: 'none',
                              cursor: 'pointer',
                            }}
                          >
                            {rec.suggestedAction.label} →
                          </button>
                        ) : null
                      )}
                    </div>

                    <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: 1.6, margin: 0 }}>
                      {rec.description}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================================================================== */}
        {/* TAB 4: Mes Candidatures & Suivi des Réponses Entreprises           */}
        {/* ================================================================== */}
        {activeTab === 'applications' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <h2 style={{ fontSize: '1.25rem', fontWeight: 900, margin: '0 0 4px', color: 'var(--text-primary)' }}>
                  Suivi de Mes Candidatures Transmises ({myApplications.length})
                </h2>
                <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', margin: 0 }}>
                  Consultez en temps réel le statut d&apos;évaluation, les réponses des entreprises, le CV adapté et la lettre envoyés.
                </p>
              </div>
            </div>

            {myApplications.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '60px 20px', background: 'var(--bg-surface)', borderRadius: '20px', border: '1px solid var(--border-default)' }}>
                <div style={{ fontSize: '2.5rem', marginBottom: '14px' }}>📋</div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '6px' }}>
                  Aucune candidature transmise pour le moment
                </h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', maxWidth: '460px', margin: '0 auto 20px' }}>
                  Explorez les offres d&apos;emploi qualifiées et postulez avec l&apos;IA en Mode Normal ou Ghost Mode pour suivre vos dossiers ici.
                </p>
                <button
                  onClick={() => setActiveTab('matches')}
                  style={{
                    padding: '10px 22px',
                    borderRadius: '12px',
                    background: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)',
                    color: '#030712',
                    fontWeight: 800,
                    fontSize: '0.88rem',
                    border: 'none',
                    cursor: 'pointer',
                  }}
                >
                  🎯 Découvrir mes Matches Vectoriels
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {myApplications.map((appItem: any) => {
                  const app = appItem.application || appItem
                  const job = appItem.job || {}
                  const statusMap: Record<string, { label: string; bg: string; color: string; icon: string }> = {
                    sent: { label: 'Transmise au recruteur', bg: 'rgba(180, 83, 9, 0.12)', color: 'var(--cyan)', icon: '✉️' },
                    reviewing: { label: 'En cours d\'évaluation', bg: 'rgba(245, 158, 11, 0.15)', color: '#F59E0B', icon: '🔍' },
                    interview_requested: { label: 'Entretien Proposé', bg: 'rgba(16, 185, 129, 0.15)', color: '#10B981', icon: '🎉' },
                    accepted: { label: 'Candidature Retenue', bg: 'rgba(16, 185, 129, 0.2)', color: '#10B981', icon: '🏆' },
                    rejected: { label: 'Non Retenue', bg: 'rgba(239, 68, 68, 0.15)', color: '#EF4444', icon: '✕' },
                  }
                  const curStatus = statusMap[app.status] || { label: app.status || 'Transmise', bg: 'var(--bg-tertiary)', color: 'var(--text-secondary)', icon: '📌' }
                  const isGhost = app.sentVia === 'ghost_mode'

                  return (
                    <div
                      key={app.id}
                      style={{
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border-default)',
                        borderRadius: '18px',
                        padding: '22px',
                        boxShadow: 'var(--shadow-sm)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '14px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px', flexWrap: 'wrap' }}>
                            <span
                              style={{
                                fontSize: '0.74rem',
                                fontWeight: 800,
                                padding: '3px 10px',
                                borderRadius: '999px',
                                background: curStatus.bg,
                                color: curStatus.color,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                              }}
                            >
                              <span>{curStatus.icon}</span>
                              <span>{curStatus.label}</span>
                            </span>

                            <span
                              style={{
                                fontSize: '0.74rem',
                                fontWeight: 800,
                                padding: '3px 10px',
                                borderRadius: '999px',
                                background: isGhost ? 'rgba(52, 211, 153, 0.12)' : 'rgba(180, 83, 9, 0.1)',
                                color: isGhost ? '#34D399' : 'var(--cyan)',
                              }}
                            >
                              {isGhost ? '🛡️ Mode Ghost (Anonyme)' : '👤 Mode Standard'}
                            </span>

                            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                              Envoyé le {new Date(app.createdAt || app.sentAt || Date.now()).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}
                            </span>
                          </div>

                          <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 4px' }}>
                            {job.title || 'Poste Sélectionné'}
                          </h3>
                          <div style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                            🏢 <strong>{job.companyName || 'Entreprise Partenaire'}</strong> • 📍 {job.city || 'Maroc / International'} • 💼 {job.contractType || 'CDI'}
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button
                            onClick={() => setViewingApplication(appItem)}
                            style={{
                              padding: '8px 16px',
                              borderRadius: '10px',
                              background: 'var(--bg-tertiary)',
                              border: '1px solid var(--border-default)',
                              color: 'var(--text-primary)',
                              fontSize: '0.82rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '6px',
                            }}
                          >
                            <span>📄</span>
                            <span>Voir le dossier & CV transmis</span>
                          </button>
                        </div>
                      </div>

                      {/* Recruiter feedback if available */}
                      {app.recruiterNotes && (
                        <div
                          style={{
                            padding: '12px 16px',
                            borderRadius: '12px',
                            background: 'rgba(180, 83, 9, 0.04)',
                            border: '1px solid rgba(180, 83, 9, 0.15)',
                            fontSize: '0.82rem',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          <strong style={{ color: 'var(--cyan)', display: 'block', marginBottom: '4px' }}>
                            💬 Message / Retour de l&apos;entreprise :
                          </strong>
                          <span>{app.recruiterNotes}</span>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Slide-over Job Details Drawer (Supports Direct Official Announcement Site) */}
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
              maxWidth: '560px',
              height: '100%',
              background: 'var(--bg-secondary)',
              borderLeft: '1px solid var(--border-default)',
              boxShadow: 'var(--shadow-xl)',
              display: 'flex',
              flexDirection: 'column',
              padding: '30px',
              overflowY: 'auto',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <span style={{ fontSize: '0.72rem', fontWeight: 800, padding: '3px 8px', borderRadius: '6px', background: 'rgba(180, 83, 9, 0.12)', color: 'var(--cyan)', textTransform: 'uppercase' }}>
                Offre Vérifiée Nexus
              </span>
              <button
                onClick={() => setSelectedJob(null)}
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-tertiary)',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                  fontSize: '1rem',
                }}
              >
                ✕
              </button>
            </div>

            <h2 style={{ fontSize: '1.45rem', fontWeight: 900, color: 'var(--text-primary)', marginBottom: '8px' }}>
              {selectedJob.title}
            </h2>
            <div style={{ fontSize: '0.92rem', color: 'var(--text-secondary)', marginBottom: '16px' }}>
              <strong>{selectedJob.company?.name || selectedJob.company || 'Entreprise Confidentielle'}</strong> • 📍 {selectedJob.city || selectedJob.location || 'Maroc / International'}
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '24px' }}>
              <span style={{ padding: '4px 10px', borderRadius: '8px', background: 'var(--bg-tertiary)', fontSize: '0.8rem', color: 'var(--text-primary)' }}>
                Contrat : {selectedJob.contractType || 'CDI'}
              </span>
              <span style={{ padding: '4px 10px', borderRadius: '8px', background: 'var(--bg-tertiary)', fontSize: '0.8rem', color: 'var(--text-primary)' }}>
                Mode : {selectedJob.workMode || 'Hybride'}
              </span>
              {selectedJob.salaryMin && (
                <span style={{ padding: '4px 10px', borderRadius: '8px', background: 'rgba(52, 211, 153, 0.12)', color: '#34D399', fontSize: '0.8rem', fontWeight: 700 }}>
                  💰 {selectedJob.salaryMin.toLocaleString()} MAD {selectedJob.salaryMax ? `- ${selectedJob.salaryMax.toLocaleString()} MAD` : ''}
                </span>
              )}
            </div>

            <div style={{ flex: 1, marginBottom: '24px' }}>
              <h4 style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '10px' }}>
                Description du poste
              </h4>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                {selectedJob.description || 'Description complète disponible sur l’annonce officielle.'}
              </p>
            </div>

            {/* Bottom Apply Bar with Direct Official Site Link */}
            <div style={{ paddingTop: '20px', borderTop: '1px solid var(--border-default)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {selectedJob.url && selectedJob.url.startsWith('http') && (
                <a
                  href={selectedJob.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    textAlign: 'center',
                    padding: '12px 20px',
                    borderRadius: '12px',
                    background: 'linear-gradient(135deg, var(--accent-warm) 0%, #3B82F6 100%)',
                    color: '#030712',
                    fontSize: '0.9rem',
                    fontWeight: 900,
                    textDecoration: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                  }}
                >
                  <span>🌐</span>
                  <span>Accéder à l&apos;annonce officielle sur le site d&apos;origine ↗</span>
                </a>
              )}

              <button
                onClick={() => {
                  setApplyJobTarget(selectedJob)
                  setSelectedJob(null)
                }}
                style={{
                  padding: '12px 24px',
                  borderRadius: '12px',
                  background: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)',
                  color: '#030712',
                  fontSize: '0.92rem',
                  fontWeight: 900,
                  border: 'none',
                  cursor: 'pointer',
                  boxShadow: '0 4px 15px rgba(180, 83, 9, 0.3)',
                }}
              >
                ✨ Postuler avec IA (Mode Normal ou Ghost) →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Profile Modal */}
      {isEditProfileOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(3, 7, 18, 0.75)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsEditProfileOpen(false)
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '640px',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-default)',
              borderRadius: '20px',
              padding: '28px',
              boxShadow: 'var(--shadow-xl)',
              maxHeight: '90vh',
              overflowY: 'auto',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h3 style={{ fontSize: '1.3rem', fontWeight: 900, color: 'var(--text-primary)', margin: 0 }}>
                Modifier mon Profil Souverain
              </h3>
              <button
                onClick={() => setIsEditProfileOpen(false)}
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-tertiary)',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                  fontSize: '1rem',
                }}
              >
                ✕
              </button>
            </div>

            {/* Avatar & Fast CV Sync */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '20px', marginBottom: '22px', padding: '16px', borderRadius: '14px', background: 'var(--bg-tertiary)' }}>
              <div style={{ position: 'relative' }}>
                <div
                  style={{
                    width: '68px',
                    height: '68px',
                    borderRadius: '50%',
                    background: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.6rem',
                    fontWeight: 900,
                    color: '#FAF8F4',
                    border: '2px solid var(--accent-warm)',
                    overflow: 'hidden',
                  }}
                >
                  {editAvatarUrl ? (
                    <img src={editAvatarUrl} alt="Avatar" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                  ) : (
                    editFirstName ? editFirstName.charAt(0).toUpperCase() : 'C'
                  )}
                </div>
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) handleDirectAvatarUpload(f)
                  }}
                />
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  style={{
                    position: 'absolute',
                    bottom: '-4px',
                    right: '-4px',
                    background: 'var(--cyan)',
                    color: '#030712',
                    border: 'none',
                    borderRadius: '50%',
                    width: '26px',
                    height: '26px',
                    cursor: 'pointer',
                    fontSize: '0.8rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 800,
                  }}
                  title="Changer la photo"
                >
                  📷
                </button>
              </div>

              {/* Fast CV Upload for auto-filling */}
              <div style={{ flex: 1, minWidth: '220px' }}>
                <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}>
                  Auto-remplissage via CV
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '8px' }}>
                  Importez un CV pour mettre à jour instantanément toutes vos informations.
                </div>
                <input
                  ref={modalCvInputRef}
                  type="file"
                  accept=".pdf,.docx,.txt"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) handleCvUploadInModal(f)
                  }}
                />
                <button
                  type="button"
                  onClick={() => modalCvInputRef.current?.click()}
                  disabled={modalCvUploading}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '8px',
                    background: 'rgba(180, 83, 9, 0.1)',
                    border: '1px solid rgba(180, 83, 9, 0.3)',
                    color: 'var(--cyan)',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {modalCvUploading ? '⚡ Analyse IA en cours...' : '📄 Téléverser un CV → Pré-remplir'}
                </button>
              </div>
            </div>

            {/* Edit Form */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Prénom
                </label>
                <input
                  type="text"
                  value={editFirstName}
                  onChange={(e) => setEditFirstName(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '10px',
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-default)',
                    color: 'var(--text-primary)',
                    fontSize: '0.9rem',
                    outline: 'none',
                  }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Nom
                </label>
                <input
                  type="text"
                  value={editLastName}
                  onChange={(e) => setEditLastName(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '10px',
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-default)',
                    color: 'var(--text-primary)',
                    fontSize: '0.9rem',
                    outline: 'none',
                  }}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Email
                </label>
                <input
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '10px',
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-default)',
                    color: 'var(--text-primary)',
                    fontSize: '0.9rem',
                    outline: 'none',
                  }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Téléphone
                </label>
                <input
                  type="text"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '10px',
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-default)',
                    color: 'var(--text-primary)',
                    fontSize: '0.9rem',
                    outline: 'none',
                  }}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Ville
                </label>
                <input
                  type="text"
                  value={editCity}
                  onChange={(e) => setEditCity(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '10px',
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-default)',
                    color: 'var(--text-primary)',
                    fontSize: '0.9rem',
                    outline: 'none',
                  }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Pays
                </label>
                <input
                  type="text"
                  value={editCountry}
                  onChange={(e) => setEditCountry(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '10px',
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-default)',
                    color: 'var(--text-primary)',
                    fontSize: '0.9rem',
                    outline: 'none',
                  }}
                />
              </div>
            </div>

            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                Titre Professionnel (Headline)
              </label>
              <input
                type="text"
                value={editHeadline}
                onChange={(e) => setEditHeadline(e.target.value)}
                placeholder="ex: Ingénieur Full Stack & Expert Cybersécurité"
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: '10px',
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-default)',
                  color: 'var(--text-primary)',
                  fontSize: '0.9rem',
                  outline: 'none',
                }}
              />
            </div>

            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                Salaire Minimum Souhaité (MAD / an)
              </label>
              <input
                type="number"
                value={editSalaryMin}
                onChange={(e) => setEditSalaryMin(e.target.value)}
                placeholder="ex: 240000"
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: '10px',
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-default)',
                  color: 'var(--text-primary)',
                  fontSize: '0.9rem',
                  outline: 'none',
                }}
              />
            </div>

            <div style={{ marginBottom: '24px' }}>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                Résumé / Bio Professionnelle
              </label>
              <textarea
                rows={3}
                value={editSummary}
                onChange={(e) => setEditSummary(e.target.value)}
                placeholder="Présentez brièvement vos compétences clés et projets phares..."
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: '10px',
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-default)',
                  color: 'var(--text-primary)',
                  fontSize: '0.9rem',
                  outline: 'none',
                  resize: 'vertical',
                }}
              />
            </div>

            {/* ─── Liens Professionnels (LinkedIn, GitHub, Portfolio) ─── */}
            <div style={{ marginBottom: '24px', padding: '16px', borderRadius: '14px', background: 'var(--bg-tertiary)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--cyan)', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span>🌐</span> Liens Professionnels & Réseaux
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                    LinkedIn URL
                  </label>
                  <input
                    type="url"
                    value={editLinkedin}
                    onChange={(e) => setEditLinkedin(e.target.value)}
                    placeholder="https://linkedin.com/in/..."
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: '8px',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-default)',
                      color: 'var(--text-primary)',
                      fontSize: '0.84rem',
                      outline: 'none',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                    GitHub URL
                  </label>
                  <input
                    type="url"
                    value={editGithub}
                    onChange={(e) => setEditGithub(e.target.value)}
                    placeholder="https://github.com/..."
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: '8px',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-default)',
                      color: 'var(--text-primary)',
                      fontSize: '0.84rem',
                      outline: 'none',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                    Portfolio / Site Web
                  </label>
                  <input
                    type="url"
                    value={editPortfolio}
                    onChange={(e) => setEditPortfolio(e.target.value)}
                    placeholder="https://mon-portfolio.dev"
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: '8px',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-default)',
                      color: 'var(--text-primary)',
                      fontSize: '0.84rem',
                      outline: 'none',
                    }}
                  />
                </div>
              </div>
            </div>

            {/* ─── Cursus & Formations (Académique) ─── */}
            <div style={{ marginBottom: '24px', padding: '16px', borderRadius: '14px', background: 'var(--bg-tertiary)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <div style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--cyan)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span>🎓</span> Cursus & Formations Académiques ({editEducations.length})
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setEditEducations((prev) => [
                      ...prev,
                      {
                        degree: '',
                        fieldOfStudy: '',
                        institution: '',
                        startYear: new Date().getFullYear() - 2,
                        endYear: new Date().getFullYear(),
                      },
                    ])
                  }
                  style={{
                    padding: '4px 10px',
                    borderRadius: '8px',
                    background: 'rgba(180, 83, 9, 0.12)',
                    border: '1px solid rgba(180, 83, 9, 0.3)',
                    color: 'var(--cyan)',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  + Ajouter une formation
                </button>
              </div>

              {editEducations.map((edu, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: '12px',
                    borderRadius: '10px',
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-default)',
                    marginBottom: '10px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                      Formation #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditEducations((prev) => prev.filter((_, i) => i !== idx))}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: '#EF4444',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Supprimer
                    </button>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '8px' }}>
                    <input
                      type="text"
                      value={edu.degree || ''}
                      onChange={(e) => {
                        const val = e.target.value
                        setEditEducations((prev) => prev.map((item, i) => (i === idx ? { ...item, degree: val } : item)))
                      }}
                      placeholder="Diplôme (ex: Diplôme d'Ingénieur, Master...)"
                      style={{
                        padding: '8px 10px',
                        borderRadius: '6px',
                        background: 'var(--bg-input)',
                        border: '1px solid var(--border-default)',
                        color: 'var(--text-primary)',
                        fontSize: '0.82rem',
                      }}
                    />
                    <input
                      type="text"
                      value={edu.institution || ''}
                      onChange={(e) => {
                        const val = e.target.value
                        setEditEducations((prev) => prev.map((item, i) => (i === idx ? { ...item, institution: val } : item)))
                      }}
                      placeholder="École / Université / Établissement"
                      style={{
                        padding: '8px 10px',
                        borderRadius: '6px',
                        background: 'var(--bg-input)',
                        border: '1px solid var(--border-default)',
                        color: 'var(--text-primary)',
                        fontSize: '0.82rem',
                      }}
                    />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '8px' }}>
                    <input
                      type="text"
                      value={edu.fieldOfStudy || ''}
                      onChange={(e) => {
                        const val = e.target.value
                        setEditEducations((prev) => prev.map((item, i) => (i === idx ? { ...item, fieldOfStudy: val } : item)))
                      }}
                      placeholder="Filière / Spécialité (ex: Cybersécurité)"
                      style={{
                        padding: '8px 10px',
                        borderRadius: '6px',
                        background: 'var(--bg-input)',
                        border: '1px solid var(--border-default)',
                        color: 'var(--text-primary)',
                        fontSize: '0.82rem',
                      }}
                    />
                    <input
                      type="number"
                      value={edu.startYear || ''}
                      onChange={(e) => {
                        const val = e.target.value
                        setEditEducations((prev) => prev.map((item, i) => (i === idx ? { ...item, startYear: val } : item)))
                      }}
                      placeholder="Année début"
                      style={{
                        padding: '8px 10px',
                        borderRadius: '6px',
                        background: 'var(--bg-input)',
                        border: '1px solid var(--border-default)',
                        color: 'var(--text-primary)',
                        fontSize: '0.82rem',
                      }}
                    />
                    <input
                      type="number"
                      value={edu.endYear || ''}
                      onChange={(e) => {
                        const val = e.target.value
                        setEditEducations((prev) => prev.map((item, i) => (i === idx ? { ...item, endYear: val } : item)))
                      }}
                      placeholder="Année fin / promo"
                      style={{
                        padding: '8px 10px',
                        borderRadius: '6px',
                        background: 'var(--bg-input)',
                        border: '1px solid var(--border-default)',
                        color: 'var(--text-primary)',
                        fontSize: '0.82rem',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* ─── Parcours & Expériences (Stages & Emplois) ─── */}
            <div style={{ marginBottom: '24px', padding: '16px', borderRadius: '14px', background: 'var(--bg-tertiary)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <div style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--cyan)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span>💼</span> Expériences, Stages & Postes ({editExperiences.length})
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setEditExperiences((prev) => [
                      ...prev,
                      {
                        title: '',
                        company: '',
                        location: 'Fès / Remote',
                        isCurrentPosition: false,
                        description: '',
                      },
                    ])
                  }
                  style={{
                    padding: '4px 10px',
                    borderRadius: '8px',
                    background: 'rgba(180, 83, 9, 0.12)',
                    border: '1px solid rgba(180, 83, 9, 0.3)',
                    color: 'var(--cyan)',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  + Ajouter une expérience / stage
                </button>
              </div>

              {editExperiences.map((exp, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: '12px',
                    borderRadius: '10px',
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-default)',
                    marginBottom: '10px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                      Poste / Stage #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditExperiences((prev) => prev.filter((_, i) => i !== idx))}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: '#EF4444',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Supprimer
                    </button>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '8px' }}>
                    <input
                      type="text"
                      value={exp.title || ''}
                      onChange={(e) => {
                        const val = e.target.value
                        setEditExperiences((prev) => prev.map((item, i) => (i === idx ? { ...item, title: val } : item)))
                      }}
                      placeholder="Intitulé du poste ou stage (ex: Stagiaire PFE, Ingénieur...)"
                      style={{
                        padding: '8px 10px',
                        borderRadius: '6px',
                        background: 'var(--bg-input)',
                        border: '1px solid var(--border-default)',
                        color: 'var(--text-primary)',
                        fontSize: '0.82rem',
                      }}
                    />
                    <input
                      type="text"
                      value={exp.company || ''}
                      onChange={(e) => {
                        const val = e.target.value
                        setEditExperiences((prev) => prev.map((item, i) => (i === idx ? { ...item, company: val } : item)))
                      }}
                      placeholder="Entreprise / Organisme actuel ou d'accueil"
                      style={{
                        padding: '8px 10px',
                        borderRadius: '6px',
                        background: 'var(--bg-input)',
                        border: '1px solid var(--border-default)',
                        color: 'var(--text-primary)',
                        fontSize: '0.82rem',
                      }}
                    />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '8px' }}>
                    <input
                      type="text"
                      value={exp.location || ''}
                      onChange={(e) => {
                        const val = e.target.value
                        setEditExperiences((prev) => prev.map((item, i) => (i === idx ? { ...item, location: val } : item)))
                      }}
                      placeholder="Ville / Localisation"
                      style={{
                        padding: '8px 10px',
                        borderRadius: '6px',
                        background: 'var(--bg-input)',
                        border: '1px solid var(--border-default)',
                        color: 'var(--text-primary)',
                        fontSize: '0.82rem',
                      }}
                    />
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(exp.isCurrentPosition)}
                        onChange={(e) => {
                          const val = e.target.checked
                          setEditExperiences((prev) => prev.map((item, i) => (i === idx ? { ...item, isCurrentPosition: val } : item)))
                        }}
                      />
                      Poste ou stage actuel
                    </label>
                  </div>
                  <textarea
                    rows={2}
                    value={exp.description || ''}
                    onChange={(e) => {
                      const val = e.target.value
                      setEditExperiences((prev) => prev.map((item, i) => (i === idx ? { ...item, description: val } : item)))
                    }}
                    placeholder="Missions principales, réalisations, technologies employées..."
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: '6px',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-default)',
                      color: 'var(--text-primary)',
                      fontSize: '0.82rem',
                    }}
                  />
                </div>
              ))}
            </div>

            {/* Modal Actions */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button
                type="button"
                onClick={() => setIsEditProfileOpen(false)}
                style={{
                  padding: '10px 20px',
                  borderRadius: '10px',
                  background: 'var(--bg-tertiary)',
                  border: '1px solid var(--border-default)',
                  color: 'var(--text-secondary)',
                  fontSize: '0.88rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleSaveFullProfile}
                disabled={savingProfile}
                style={{
                  padding: '10px 24px',
                  borderRadius: '10px',
                  background: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)',
                  border: 'none',
                  color: '#030712',
                  fontSize: '0.88rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  boxShadow: '0 4px 15px rgba(180, 83, 9, 0.25)',
                }}
              >
                {savingProfile ? 'Enregistrement...' : 'Enregistrer les Modifications'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Nexus AI Copilot Chat */}
      <NexusAIChat mode="candidate_coach" candidateName={user?.firstName} />

      {/* Interactive AI Application Wizard Modal (Normal / Ghost, AI CV Alignment & Letter, Email Confirmation) */}
      <JobApplyModal
        isOpen={Boolean(applyJobTarget)}
        onClose={() => setApplyJobTarget(null)}
        job={applyJobTarget}
        candidateUser={user}
        candidateProfile={profile}
        candidateSkills={skills}
        onSuccess={() => {
          loadData(false, searchQuery)
        }}
      />

      {/* Dossier de Candidature Transmis & Suivi Modal */}
      {viewingApplication && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 99999,
            background: 'rgba(3, 7, 18, 0.8)',
            backdropFilter: 'blur(10px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '720px',
              maxHeight: '90vh',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-default)',
              borderRadius: '20px',
              padding: '28px',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 20px 50px rgba(0, 0, 0, 0.5)',
              overflowY: 'auto',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px' }}>
              <div>
                <span style={{ fontSize: '0.74rem', fontWeight: 800, padding: '3px 10px', borderRadius: '999px', background: 'rgba(180, 83, 9, 0.12)', color: 'var(--cyan)' }}>
                  Dossier Officiel Transmis
                </span>
                <h3 style={{ fontSize: '1.3rem', fontWeight: 900, color: 'var(--text-primary)', margin: '8px 0 4px' }}>
                  {viewingApplication.job?.title || 'Candidature Transmise'}
                </h3>
                <div style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                  🏢 {viewingApplication.job?.companyName || 'Entreprise'} • Envoyé le {new Date(viewingApplication.application?.createdAt || viewingApplication.application?.sentAt || Date.now()).toLocaleDateString('fr-FR')}
                </div>
              </div>

              <button
                onClick={() => setViewingApplication(null)}
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-tertiary)',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                  fontSize: '1rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                ✕
              </button>
            </div>

            {/* Recruiter feedback / company response */}
            {viewingApplication.application?.recruiterNotes && (
              <div
                style={{
                  padding: '14px 18px',
                  borderRadius: '14px',
                  background: 'rgba(180, 83, 9, 0.08)',
                  border: '1px solid rgba(180, 83, 9, 0.25)',
                  marginBottom: '20px',
                  fontSize: '0.85rem',
                }}
              >
                <strong style={{ color: 'var(--cyan)', display: 'block', marginBottom: '4px' }}>
                  💬 Retour du Recruteur / Entreprise :
                </strong>
                <p style={{ margin: 0, color: 'var(--text-primary)' }}>
                  {viewingApplication.application.recruiterNotes}
                </p>
              </div>
            )}

            {/* Lettre de Motivation transmise */}
            {viewingApplication.application?.coverLetter && (
              <div style={{ marginBottom: '20px' }}>
                <h4 style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '8px' }}>
                  ✉️ Lettre de Motivation Transmise :
                </h4>
                <div
                  style={{
                    padding: '16px',
                    borderRadius: '12px',
                    background: 'var(--bg-tertiary)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: '0.82rem',
                    color: 'var(--text-secondary)',
                    whiteSpace: 'pre-wrap',
                    lineHeight: 1.6,
                    maxHeight: '200px',
                    overflowY: 'auto',
                  }}
                >
                  {viewingApplication.application.coverLetter}
                </div>
              </div>
            )}

            {/* CV Adapté transmis */}
            <div>
              <h4 style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '8px' }}>
                📄 CV Adapté ATS Transmis au Recruteur :
              </h4>
              <div
                style={{
                  padding: '16px',
                  borderRadius: '12px',
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-default)',
                  fontSize: '0.8rem',
                  color: 'var(--text-primary)',
                  whiteSpace: 'pre-wrap',
                  lineHeight: 1.6,
                  fontFamily: 'monospace',
                  maxHeight: '260px',
                  overflowY: 'auto',
                }}
              >
                {(() => {
                  try {
                    const parsed = JSON.parse(viewingApplication.application?.transmissionError || '{}')
                    if (parsed.tailoredCvText) return parsed.tailoredCvText
                  } catch {}
                  return `CURRICULUM VITAE PROFESSIONNEL ATS\nCandidat : ${user?.firstName ? `${user.firstName} ${user.lastName || ''}` : 'Talent Nexus'}\nPoste : ${viewingApplication.job?.title}\nEntreprise : ${viewingApplication.job?.companyName}\nMode : ${viewingApplication.application?.sentVia === 'ghost_mode' ? 'Ghost Mode' : 'Standard'}\nStatut : Transmis et certifié par SmartMatch Nexus`
                })()}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '20px', flexWrap: 'wrap', gap: '10px' }}>
              <button
                type="button"
                onClick={() => {
                  const printWindow = window.open('', '_blank')
                  if (!printWindow) return
                  const parsed = (() => {
                    try { return JSON.parse(viewingApplication.application?.transmissionError || '{}') } catch { return {} }
                  })()
                  const cvBody = parsed.tailoredCvText || 'Curriculum Vitae SmartMatch Nexus'
                  printWindow.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Dossier Candidature - ${viewingApplication.job?.title}</title><style>@page{size:A4;margin:15mm;}body{font-family:-apple-system,BlinkMacSystemFont,sans-serif;color:#0F172A;padding:20px;line-height:1.6;}h1{color:#0284C7;border-bottom:2px solid var(--accent-warm);padding-bottom:6px;}</style></head><body><h1>Candidature — ${viewingApplication.job?.title}</h1><p><strong>Entreprise :</strong> ${viewingApplication.job?.companyName}</p><hr/><pre style="white-space:pre-wrap;font-family:inherit;">${cvBody}</pre><hr/><h3>Lettre de motivation :</h3><p style="white-space:pre-wrap;">${viewingApplication.application?.coverLetter || ''}</p><script>window.onload=function(){setTimeout(function(){window.print();},250);};</script></body></html>`)
                  printWindow.document.close()
                }}
                style={{
                  padding: '9px 18px',
                  borderRadius: '10px',
                  background: 'rgba(180, 83, 9, 0.12)',
                  border: '1px solid rgba(180, 83, 9, 0.3)',
                  color: 'var(--cyan)',
                  fontSize: '0.84rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <span>📥</span>
                <span>Télécharger / Imprimer en PDF</span>
              </button>

              <button
                onClick={() => setViewingApplication(null)}
                style={{
                  padding: '10px 22px',
                  borderRadius: '10px',
                  background: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)',
                  color: '#030712',
                  fontWeight: 800,
                  fontSize: '0.86rem',
                  border: 'none',
                  cursor: 'pointer',
                }}
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
