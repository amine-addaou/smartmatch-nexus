'use client'

import { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { NexusAIChat } from '@/components/NexusAIChat'

interface SkillItem {
  name: string
  level: string
  yearsOfExperience?: number
}

interface ExperienceItem {
  title: string
  company: string
  startDate: string
  endDate: string
  description: string
  isCurrentPosition?: boolean
}

interface EducationItem {
  degree: string
  field: string
  institution: string
  startYear: number
  endYear: number
}

interface LanguageItem {
  name: string
  level: string
}

const STEP_LABELS = [
  'Import CV',
  'Identité & Photo',
  'Parcours & Compétences',
  'Préférences & Discrétion',
  'Activation',
] as const

function inferExperienceLevel(headline: string, years?: number, experiencesCount?: number): 'junior' | 'mid' | 'senior' | 'expert' {
  const h = (headline || '').toLowerCase()
  if (/élève|eleve|étudiant|etudiant|stagiaire|intern|junior|débutant|debutant|alternant|apprenti/.test(h)) {
    return 'junior'
  }
  if (typeof years === 'number' && !Number.isNaN(years)) {
    if (years <= 2) return 'junior'
    if (years <= 5) return 'mid'
    if (years <= 8) return 'senior'
    return 'expert'
  }
  if (/lead|principal|architect|directeur|vp|head of|staff/.test(h)) return 'expert'
  if (/senior|confirmé|confirme/.test(h)) return 'senior'
  if (experiencesCount && experiencesCount >= 4) return 'senior'
  if (experiencesCount && experiencesCount >= 2) return 'mid'
  return 'junior'
}

function isMoroccoLocation(city: string, country: string): boolean {
  const combined = `${city} ${country}`.toLowerCase()
  return /maroc|morocco|casablanca|rabat|fès|fes|tanger|tangier|marrakech|agadir|meknès|meknes|oujda|kénitra|kenitra|tétouan|tetouan|mohammedia|el jadida/.test(
    combined
  )
}

export default function CandidateOnboardingPage() {
  const router = useRouter()
  const [step, setStep] = useState<number>(1)
  const totalSteps = STEP_LABELS.length

  // Identity & Profile
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null)
  const [currentCity, setCurrentCity] = useState('')
  const [currentCountry, setCurrentCountry] = useState('Maroc')
  const [headline, setHeadline] = useState('')
  const [experienceLevel, setExperienceLevel] = useState<'junior' | 'mid' | 'senior' | 'expert'>('junior')
  const [desiredSalaryMin, setDesiredSalaryMin] = useState<string>('')
  const [linkedinUrl, setLinkedinUrl] = useState('')
  const [githubUrl, setGithubUrl] = useState('')
  const [portfolioUrl, setPortfolioUrl] = useState('')
  const [summary, setSummary] = useState('')

  // CV Extraction state
  const [cvFileName, setCvFileName] = useState<string | null>(null)
  const [cvLoading, setCvLoading] = useState(false)
  const [cvStatusMsg, setCvStatusMsg] = useState<string | null>(null)
  const [cvError, setCvError] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const cvInputRef = useRef<HTMLInputElement>(null)
  const avatarInputRef = useRef<HTMLInputElement>(null)

  // Structured CV Data
  const [skills, setSkills] = useState<SkillItem[]>([])
  const [newSkillName, setNewSkillName] = useState('')
  const [experiences, setExperiences] = useState<ExperienceItem[]>([])
  const [educations, setEducations] = useState<EducationItem[]>([])
  const [languages, setLanguages] = useState<LanguageItem[]>([
    { name: 'Français', level: 'Courant' },
    { name: 'Anglais', level: 'Professionnel' },
  ])

  // Preferences & Privacy
  const [desiredContracts, setDesiredContracts] = useState<string[]>(['cdi', 'stage'])
  const [desiredWorkModes, setDesiredWorkModes] = useState<string[]>(['hybrid', 'remote'])
  const [availability, setAvailability] = useState<'immediately' | 'one_month' | 'three_months'>('immediately')
  const [ghostMode, setGhostMode] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  // ALWAYS scroll smoothly to the top when moving between steps
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [step])

  // Load existing profile on mount
  useEffect(() => {
    async function initProfile() {
      try {
        const res = await fetch('/api/v1/candidates/me/profile', { credentials: 'include' })
        if (!res.ok) return
        const json = await res.json()
        if (!json.success) return

        const u = json.data?.user
        const p = json.data?.profile
        if (u) {
          if (u.firstName) setFirstName(u.firstName)
          if (u.lastName) setLastName(u.lastName)
          if (u.email) setEmail(u.email)
          if (u.avatarUrl) setAvatarPreview(u.avatarUrl)
        }
        if (p) {
          if (p.headline) setHeadline(p.headline)
          if (p.phoneNumber) setPhone(p.phoneNumber)
          if (p.currentCity) setCurrentCity(p.currentCity)
          if (p.currentCountry) setCurrentCountry(p.currentCountry)
          if (p.summary) setSummary(p.summary)
          if (p.linkedinUrl) setLinkedinUrl(p.linkedinUrl)
          if (p.githubUrl) setGithubUrl(p.githubUrl)
          if (p.portfolioUrl) setPortfolioUrl(p.portfolioUrl)
          if (p.desiredSalaryMin) setDesiredSalaryMin(String(p.desiredSalaryMin))
          if (p.experienceLevel) setExperienceLevel(p.experienceLevel)
          if (p.ghostModeEnabled !== undefined) setGhostMode(Boolean(p.ghostModeEnabled))
          if (Array.isArray(p.desiredContracts) && p.desiredContracts.length) setDesiredContracts(p.desiredContracts)
          if (Array.isArray(p.desiredWorkModes) && p.desiredWorkModes.length) setDesiredWorkModes(p.desiredWorkModes)
          if (p.availability) setAvailability(p.availability)
        }
        if (Array.isArray(json.data?.skills) && json.data.skills.length) {
          setSkills(json.data.skills)
        }
        if (Array.isArray(json.data?.experiences) && json.data.experiences.length) {
          setExperiences(json.data.experiences)
        }
        if (Array.isArray(json.data?.educations) && json.data.educations.length) {
          setEducations(json.data.educations)
        }
      } catch {
        // Non-blocking initial fetch
      }
    }
    initProfile()
  }, [])

  const applyExtractedData = (ext: any) => {
    if (!ext) return
    if (ext.firstName) setFirstName(ext.firstName)
    if (ext.lastName) setLastName(ext.lastName)
    if (ext.phone || ext.phoneNumber) setPhone(ext.phone || ext.phoneNumber)

    let detectedCity = currentCity
    let detectedCountry = currentCountry
    if (ext.location) {
      const parts = String(ext.location).split(',').map((s: string) => s.trim()).filter(Boolean)
      if (parts[0]) {
        detectedCity = parts[0]
        setCurrentCity(parts[0])
      }
      if (parts[1]) {
        detectedCountry = parts[1]
        setCurrentCountry(parts[1])
      } else if (isMoroccoLocation(parts[0] || '', '')) {
        detectedCountry = 'Maroc'
        setCurrentCountry('Maroc')
      }
    }

    const detectedHeadline = ext.headline || ext.title || headline
    if (detectedHeadline) setHeadline(detectedHeadline)
    if (ext.summary) setSummary(ext.summary)
    if (ext.linkedinUrl) setLinkedinUrl(ext.linkedinUrl)
    if (ext.githubUrl) setGithubUrl(ext.githubUrl)
    if (ext.portfolioUrl) setPortfolioUrl(ext.portfolioUrl)

    if (Array.isArray(ext.skills) && ext.skills.length > 0) {
      setSkills(
        ext.skills.map((s: any) =>
          typeof s === 'string'
            ? { name: s, level: 'intermediate' }
            : { name: s.name || String(s), level: s.level || 'intermediate', yearsOfExperience: s.yearsOfExperience }
        )
      )
    }

    if (Array.isArray(ext.experiences) && ext.experiences.length > 0) {
      setExperiences(
        ext.experiences.map((e: any) => ({
          title: e.title || 'Poste',
          company: e.company || 'Organisation',
          startDate: e.startDate || '',
          endDate: e.endDate || (e.isCurrentPosition ? 'Présent' : ''),
          description: e.description || '',
          isCurrentPosition: Boolean(e.isCurrentPosition),
        }))
      )
    }

    if (Array.isArray(ext.educations) && ext.educations.length > 0) {
      setEducations(
        ext.educations.map((ed: any) => ({
          degree: ed.degree || 'Diplôme',
          field: ed.field || ed.fieldOfStudy || '',
          institution: ed.institution || '',
          startYear: Number(ed.startYear) || 2021,
          endYear: Number(ed.endYear) || 2025,
        }))
      )
    }

    if (Array.isArray(ext.languages) && ext.languages.length > 0) {
      setLanguages(
        ext.languages.map((l: any) =>
          typeof l === 'string' ? { name: l, level: 'Professionnel' } : { name: l.name || String(l), level: l.level || 'Professionnel' }
        )
      )
    }

    // Intelligent seniority inference (never mislabel a student as Senior!)
    const inferredLevel = inferExperienceLevel(
      detectedHeadline,
      ext.totalYearsExperience ?? ext.yearsOfExperience,
      ext.experiences?.length
    )
    setExperienceLevel(inferredLevel)

    // Adapt contract suggestions for students/juniors
    if (inferredLevel === 'junior' && /élève|eleve|étudiant|etudiant|stagiaire/.test(detectedHeadline.toLowerCase())) {
      setDesiredContracts(['stage', 'alternance', 'cdi'])
    }

    if (isMoroccoLocation(detectedCity, detectedCountry) && !desiredSalaryMin) {
      setDesiredSalaryMin('')
    }
  }

  const handleCvUpload = async (f: File) => {
    setCvFileName(f.name)
    setCvLoading(true)
    setCvError(null)
    setCvStatusMsg('Analyse automatique de votre CV en cours...')

    try {
      const formData = new FormData()
      formData.append('file', f)

      const res = await fetch('/api/v1/candidates/me/documents', {
        method: 'POST',
        credentials: 'include',
        body: formData,
      })
      const data = await res.json().catch(() => null)

      if (res.ok && data?.success && data.data?.document) {
        if (data.data.extractedAvatarUrl) {
          setAvatarPreview(data.data.extractedAvatarUrl)
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new Event('nexus-user-updated'))
          }
        }
        const docId = data.data.document.id
        let extracted = false

        for (let attempt = 0; attempt < 10; attempt++) {
          await new Promise((r) => setTimeout(r, 900))
          const dRes = await fetch(`/api/v1/candidates/me/documents/${docId}`, { credentials: 'include' }).catch(() => null)
          if (dRes?.ok) {
            const dData = await dRes.json().catch(() => null)
            const ext = dData?.data?.extractedData
            if (ext && (ext.headline || ext.skills?.length || ext.firstName || ext.experiences?.length)) {
              applyExtractedData(ext)
              extracted = true
              break
            }
          }
        }

        setCvLoading(false)
        setCvStatusMsg(
          extracted
            ? 'Votre CV a été analysé avec succès. Tous vos champs ont été pré-remplis automatiquement.'
            : 'CV importé avec succès. Vérifiez et complétez vos informations ci-dessous.'
        )
        setStep(2)
      } else {
        setCvLoading(false)
        setCvError(data?.error?.message || 'Impossible de lire ce fichier. Utilisez un format PDF ou DOCX.')
      }
    } catch {
      setCvLoading(false)
      setCvError('Erreur lors du téléversement du CV. Veuillez réessayer.')
    }
  }

  const handleAvatarSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (!f) return
    if (f.size > 5 * 1024 * 1024) {
      setSaveError('La photo ne doit pas dépasser 5 Mo.')
      return
    }
    const reader = new FileReader()
    reader.onload = (event) => {
      setAvatarPreview(event.target?.result as string)
    }
    reader.readAsDataURL(f)
  }

  const toggleItem = (list: string[], value: string, setter: (v: string[]) => void) => {
    if (list.includes(value)) {
      if (list.length > 1) setter(list.filter((i) => i !== value))
    } else {
      setter([...list, value])
    }
  }

  const handleAddSkill = () => {
    const clean = newSkillName.trim()
    if (!clean) return
    if (!skills.some((s) => s.name.toLowerCase() === clean.toLowerCase())) {
      setSkills([...skills, { name: clean, level: 'intermediate' }])
    }
    setNewSkillName('')
  }

  const handleFinalize = async () => {
    setSaving(true)
    setSaveError(null)
    try {
      const profilePayload: Record<string, any> = {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        avatarUrl: avatarPreview || undefined,
        headline: headline.trim(),
        phoneNumber: phone.trim(),
        currentCity: currentCity.trim(),
        currentCountry: currentCountry.trim(),
        linkedinUrl: linkedinUrl.trim() || undefined,
        githubUrl: githubUrl.trim() || undefined,
        portfolioUrl: portfolioUrl.trim() || undefined,
        summary: summary.trim(),
        experienceLevel,
        desiredContracts,
        desiredWorkModes,
        availability,
        ghostModeEnabled: ghostMode,
        languages,
        educations,
        experiences,
      }
      if (desiredSalaryMin.trim()) {
        profilePayload['desiredSalaryMin'] = Number(desiredSalaryMin)
      }

      const res = await fetch('/api/v1/candidates/me/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(profilePayload),
      })

      if (!res.ok) {
        const errData = await res.json().catch(() => null)
        throw new Error(errData?.error?.message || 'Impossible de sauvegarder votre profil.')
      }

      // Sync skills if extracted or added
      if (skills.length > 0) {
        await fetch('/api/v1/candidates/me/skills', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ skills }),
        }).catch(() => {})
      }

      router.push('/candidate')
    } catch (err: any) {
      setSaveError(err.message || 'Une erreur est survenue lors de la finalisation.')
    } finally {
      setSaving(false)
    }
  }

  const moroccoMode = isMoroccoLocation(currentCity, currentCountry)
  const initials = `${(firstName || 'A')[0] || 'A'}${(lastName || '')[0] || ''}`.toUpperCase()

  return (
    <div style={{ maxWidth: '940px', margin: '0 auto', padding: '44px 24px 96px' }}>
      {/* Clean Editorial Stepper */}
      <div style={{ marginBottom: '34px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.09em', color: 'var(--accent-warm)' }}>
            Configuration intelligente &middot; Étape {step} sur {totalSteps}
          </div>
          <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-muted)' }}>
            {STEP_LABELS[step - 1]}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${totalSteps}, 1fr)`, gap: '8px' }}>
          {STEP_LABELS.map((label, idx) => {
            const stepNum = idx + 1
            const done = stepNum < step
            const active = stepNum === step
            return (
              <button
                key={label}
                type="button"
                onClick={() => stepNum <= step && setStep(stepNum)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  padding: 0,
                  cursor: stepNum <= step ? 'pointer' : 'default',
                  textAlign: 'left',
                }}
              >
                <div
                  style={{
                    height: '5px',
                    borderRadius: '999px',
                    background: done || active ? 'var(--accent-warm)' : 'var(--border-default)',
                    opacity: done ? 0.55 : 1,
                    transition: 'all 0.25s ease',
                    marginBottom: '6px',
                  }}
                />
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: active ? 700 : 500,
                    color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                    display: 'block',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {label}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Main Editorial Card */}
      <div
        style={{
          padding: 'clamp(24px, 4vw, 44px)',
          borderRadius: '28px',
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-default)',
          boxShadow: 'var(--shadow-lg)',
        }}
      >
        {cvStatusMsg && step === 2 && (
          <div
            style={{
              marginBottom: '24px',
              padding: '14px 18px',
              borderRadius: '14px',
              background: 'rgba(16, 185, 129, 0.1)',
              border: '1px solid rgba(16, 185, 129, 0.28)',
              color: '#047857',
              fontSize: '0.9rem',
              fontWeight: 600,
            }}
          >
            {cvStatusMsg}
          </div>
        )}

        {(cvError || saveError) && (
          <div
            style={{
              marginBottom: '24px',
              padding: '14px 18px',
              borderRadius: '14px',
              background: 'rgba(220, 38, 38, 0.08)',
              border: '1px solid rgba(220, 38, 38, 0.28)',
              color: '#B91C1C',
              fontSize: '0.9rem',
              fontWeight: 600,
            }}
          >
            {cvError || saveError}
          </div>
        )}

        {/* ================================================================ */}
        {/* STEP 1: SMART CV IMPORT                                          */}
        {/* ================================================================ */}
        {step === 1 && (
          <div>
            <div style={{ textAlign: 'center', maxWidth: '640px', margin: '0 auto 32px' }}>
              <h1 style={{ margin: '0 0 12px', fontSize: 'clamp(1.85rem, 3.6vw, 2.75rem)', fontWeight: 800, lineHeight: 1.08, letterSpacing: '-0.03em', color: 'var(--text-primary)' }}>
                Créez votre profil en{' '}
                <span style={{ fontFamily: "'Instrument Serif', Georgia, serif", fontStyle: 'italic', fontWeight: 400, color: 'var(--accent-warm)' }}>
                  un seul geste.
                </span>
              </h1>
              <p style={{ margin: 0, fontSize: '0.98rem', lineHeight: 1.68, color: 'var(--text-secondary)' }}>
                Importez votre CV (PDF ou DOCX) : notre moteur extrait automatiquement vos coordonnées, votre niveau, vos compétences, vos expériences et vos formations.
              </p>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault()
                setIsDragging(true)
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault()
                setIsDragging(false)
                const dropped = e.dataTransfer.files?.[0]
                if (dropped) handleCvUpload(dropped)
              }}
              onClick={() => !cvLoading && cvInputRef.current?.click()}
              style={{
                padding: '44px 24px',
                borderRadius: '22px',
                border: `2px dashed ${isDragging ? 'var(--accent-warm)' : 'var(--border-default)'}`,
                background: isDragging ? 'var(--accent-soft)' : 'var(--bg-tertiary)',
                textAlign: 'center',
                cursor: cvLoading ? 'wait' : 'pointer',
                transition: 'all 0.2s ease',
                marginBottom: '28px',
              }}
            >
              <input
                ref={cvInputRef}
                type="file"
                accept=".pdf,.doc,.docx"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) handleCvUpload(f)
                }}
              />

              <div
                style={{
                  width: '56px',
                  height: '56px',
                  borderRadius: '16px',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-default)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 16px',
                  color: 'var(--accent-warm)',
                }}
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="17 8 12 3 7 8" />
                  <line x1="12" y1="3" x2="12" y2="15" />
                </svg>
              </div>

              <div style={{ fontSize: '1.08rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '6px' }}>
                {cvLoading ? 'Lecture et structuration de votre CV...' : cvFileName ? `Fichier sélectionné : ${cvFileName}` : 'Glissez votre CV ici ou cliquez pour importer'}
              </div>
              <div style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                Formats acceptés : PDF, DOCX (max 10 Mo) &middot; Pré-remplissage complet et vérifiable
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '14px', marginBottom: '30px' }}>
              {[
                { t: 'Extraction complète', d: 'Identité, ville, compétences, expériences et diplômes pré-remplis.' },
                { t: 'Niveau adapté', d: 'Détection automatique étudiant, junior, confirmé ou senior.' },
                { t: 'Mode Discret natif', d: 'Vous gardez le contrôle total sur votre visibilité.' },
              ].map((item) => (
                <div key={item.t} style={{ padding: '16px 18px', borderRadius: '16px', background: 'var(--bg-tertiary)', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)', marginBottom: '4px' }}>{item.t}</div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>{item.d}</div>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
              <button
                type="button"
                onClick={() => setStep(2)}
                style={secondaryBtnStyle}
              >
                Remplir manuellement sans CV
              </button>
              <button
                type="button"
                onClick={() => cvInputRef.current?.click()}
                disabled={cvLoading}
                style={primaryBtnStyle}
              >
                {cvLoading ? 'Analyse en cours...' : 'Importer mon CV →'}
              </button>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* STEP 2: IDENTITY & PROFILE PHOTO                                 */}
        {/* ================================================================ */}
        {step === 2 && (
          <div>
            <div style={{ marginBottom: '26px' }}>
              <h2 style={stepTitleStyle}>Identité &amp; Photo de profil</h2>
              <p style={stepSubStyle}>
                Vérifiez les informations extraites de votre CV et ajoutez une photo professionnelle si vous le souhaitez.
              </p>
            </div>

            {/* Avatar Upload Card */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '20px',
                padding: '20px 22px',
                borderRadius: '20px',
                background: 'var(--bg-tertiary)',
                border: '1px solid var(--border-default)',
                marginBottom: '26px',
                flexWrap: 'wrap',
              }}
            >
              <div
                style={{
                  width: '74px',
                  height: '74px',
                  borderRadius: '50%',
                  background: 'var(--text-primary)',
                  color: 'var(--bg-primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '1.5rem',
                  fontWeight: 800,
                  overflow: 'hidden',
                  flexShrink: 0,
                  border: '2px solid var(--accent-warm)',
                }}
              >
                {avatarPreview ? (
                  <img src={avatarPreview} alt="Photo de profil" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  initials
                )}
              </div>

              <div style={{ flex: 1, minWidth: '200px' }}>
                <div style={{ fontWeight: 800, fontSize: '0.98rem', color: 'var(--text-primary)', marginBottom: '4px' }}>
                  Photo de profil
                </div>
                <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '12px' }}>
                  JPG, PNG ou WebP (max 5 Mo). Automatiquement masquée si le Mode Discret est actif.
                </div>
                <input ref={avatarInputRef} type="file" accept="image/jpeg,image/png,image/webp" style={{ display: 'none' }} onChange={handleAvatarSelect} />
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <button type="button" onClick={() => avatarInputRef.current?.click()} style={secondaryBtnStyle}>
                    {avatarPreview ? 'Changer la photo' : 'Choisir une photo'}
                  </button>
                  {avatarPreview && (
                    <button type="button" onClick={() => setAvatarPreview(null)} style={{ ...secondaryBtnStyle, color: '#DC2626' }}>
                      Retirer
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Clean 2-Col Form */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px', marginBottom: '18px' }}>
              <label style={fieldLabelStyle}>
                <span>Prénom *</span>
                <input value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="Ex : Amine" style={inputStyle} />
              </label>
              <label style={fieldLabelStyle}>
                <span>Nom *</span>
                <input value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="Ex : Addaou" style={inputStyle} />
              </label>
              <label style={fieldLabelStyle}>
                <span>Adresse e-mail</span>
                <input value={email} disabled style={{ ...inputStyle, opacity: 0.72 }} />
              </label>
              <label style={fieldLabelStyle}>
                <span>Téléphone</span>
                <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+212 6..." style={inputStyle} />
              </label>
              <label style={fieldLabelStyle}>
                <span>Ville *</span>
                <input value={currentCity} onChange={(e) => setCurrentCity(e.target.value)} placeholder="Fès, Casablanca, Rabat..." style={inputStyle} />
              </label>
              <label style={fieldLabelStyle}>
                <span>Pays *</span>
                <input value={currentCountry} onChange={(e) => setCurrentCountry(e.target.value)} placeholder="Maroc" style={inputStyle} />
              </label>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '18px' }}>
              <label style={{ ...fieldLabelStyle, gridColumn: 'span 1' }}>
                <span>Titre professionnel *</span>
                <input value={headline} onChange={(e) => setHeadline(e.target.value)} placeholder="Ex : Élève Ingénieur en Cybersécurité" style={inputStyle} />
              </label>
              <label style={fieldLabelStyle}>
                <span>Niveau d&apos;expérience</span>
                <select value={experienceLevel} onChange={(e) => setExperienceLevel(e.target.value as any)} style={inputStyle}>
                  <option value="junior">Étudiant / Junior (0–2 ans)</option>
                  <option value="mid">Confirmé (2–5 ans)</option>
                  <option value="senior">Senior (5–8 ans)</option>
                  <option value="expert">Expert / Lead (8+ ans)</option>
                </select>
              </label>
              <label style={fieldLabelStyle}>
                <span>Rémunération souhaitée ({moroccoMode ? 'MAD / mois' : '€ / an'}) — optionnel</span>
                <input
                  type="number"
                  value={desiredSalaryMin}
                  onChange={(e) => setDesiredSalaryMin(e.target.value)}
                  placeholder={moroccoMode ? 'Ex : 12000' : 'Ex : 45000'}
                  style={inputStyle}
                />
              </label>
            </div>

            <label style={{ ...fieldLabelStyle, marginBottom: '18px' }}>
              <span>Résumé de votre parcours</span>
              <textarea
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Présentez en quelques lignes vos domaines d'expertise, vos réalisations et ce que vous recherchez..."
                style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.6 }}
              />
            </label>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px', marginBottom: '28px' }}>
              <label style={fieldLabelStyle}>
                <span>LinkedIn (optionnel)</span>
                <input value={linkedinUrl} onChange={(e) => setLinkedinUrl(e.target.value)} placeholder="https://linkedin.com/in/..." style={inputStyle} />
              </label>
              <label style={fieldLabelStyle}>
                <span>GitHub (optionnel)</span>
                <input value={githubUrl} onChange={(e) => setGithubUrl(e.target.value)} placeholder="https://github.com/..." style={inputStyle} />
              </label>
              <label style={fieldLabelStyle}>
                <span>Portfolio (optionnel)</span>
                <input value={portfolioUrl} onChange={(e) => setPortfolioUrl(e.target.value)} placeholder="https://..." style={inputStyle} />
              </label>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <button type="button" onClick={() => setStep(1)} style={secondaryBtnStyle}>
                ← Retour
              </button>
              <button type="button" onClick={() => setStep(3)} style={primaryBtnStyle}>
                Suivant : Parcours &amp; Compétences →
              </button>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* STEP 3: SKILLS, EXPERIENCES & EDUCATIONS                         */}
        {/* ================================================================ */}
        {step === 3 && (
          <div>
            <div style={{ marginBottom: '26px' }}>
              <h2 style={stepTitleStyle}>Compétences, Expériences &amp; Formations</h2>
              <p style={stepSubStyle}>
                Ajustez librement les éléments détectés dans votre CV pour affiner vos recommandations d&apos;offres.
              </p>
            </div>

            {/* Skills */}
            <div style={{ marginBottom: '28px' }}>
              <div style={{ fontWeight: 800, fontSize: '0.96rem', color: 'var(--text-primary)', marginBottom: '12px' }}>
                Compétences clés ({skills.length})
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
                {skills.map((sk) => (
                  <span
                    key={sk.name}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '7px 12px',
                      borderRadius: '999px',
                      background: 'var(--accent-soft)',
                      color: 'var(--accent-warm)',
                      fontSize: '0.84rem',
                      fontWeight: 700,
                    }}
                  >
                    <span>{sk.name}</span>
                    <button
                      type="button"
                      onClick={() => setSkills(skills.filter((s) => s.name !== sk.name))}
                      style={{ background: 'transparent', border: 'none', color: 'inherit', cursor: 'pointer', fontWeight: 800, padding: 0 }}
                      aria-label={`Supprimer ${sk.name}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
              <div style={{ display: 'flex', gap: '8px', maxWidth: '440px' }}>
                <input
                  value={newSkillName}
                  onChange={(e) => setNewSkillName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddSkill())}
                  placeholder="Ajouter une compétence (ex : Python, Réseaux, React)..."
                  style={{ ...inputStyle, flex: 1 }}
                />
                <button type="button" onClick={handleAddSkill} style={secondaryBtnStyle}>
                  Ajouter
                </button>
              </div>
            </div>

            {/* Experiences */}
            <div style={{ marginBottom: '28px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <div style={{ fontWeight: 800, fontSize: '0.96rem', color: 'var(--text-primary)' }}>
                  Expériences &amp; Projets ({experiences.length})
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setExperiences([
                      ...experiences,
                      { title: '', company: '', startDate: '2024', endDate: 'Présent', description: '', isCurrentPosition: true },
                    ])
                  }
                  style={{ ...secondaryBtnStyle, padding: '7px 14px', fontSize: '0.8rem' }}
                >
                  + Ajouter une expérience
                </button>
              </div>

              {experiences.length === 0 ? (
                <div style={{ padding: '18px', borderRadius: '14px', background: 'var(--bg-tertiary)', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                  Aucune expérience ajoutée pour le moment. Vous pouvez ajouter vos stages ou projets académiques.
                </div>
              ) : (
                <div style={{ display: 'grid', gap: '12px' }}>
                  {experiences.map((exp, idx) => (
                    <div key={idx} style={{ padding: '16px', borderRadius: '16px', background: 'var(--bg-tertiary)', border: '1px solid var(--border-subtle)', display: 'grid', gap: '10px' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
                        <input
                          value={exp.title}
                          onChange={(e) => setExperiences(experiences.map((item, i) => (i === idx ? { ...item, title: e.target.value } : item)))}
                          placeholder="Intitulé du poste / stage"
                          style={inputStyle}
                        />
                        <input
                          value={exp.company}
                          onChange={(e) => setExperiences(experiences.map((item, i) => (i === idx ? { ...item, company: e.target.value } : item)))}
                          placeholder="Entreprise / Organisation"
                          style={inputStyle}
                        />
                      </div>
                      <textarea
                        rows={2}
                        value={exp.description}
                        onChange={(e) => setExperiences(experiences.map((item, i) => (i === idx ? { ...item, description: e.target.value } : item)))}
                        placeholder="Missions principales et résultats obtenus..."
                        style={{ ...inputStyle, resize: 'vertical' }}
                      />
                      <div style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          onClick={() => setExperiences(experiences.filter((_, i) => i !== idx))}
                          style={{ background: 'transparent', border: 'none', color: '#DC2626', fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer' }}
                        >
                          Supprimer
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Educations */}
            <div style={{ marginBottom: '30px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <div style={{ fontWeight: 800, fontSize: '0.96rem', color: 'var(--text-primary)' }}>
                  Formations ({educations.length})
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setEducations([
                      ...educations,
                      { degree: '', field: '', institution: '', startYear: 2022, endYear: 2026 },
                    ])
                  }
                  style={{ ...secondaryBtnStyle, padding: '7px 14px', fontSize: '0.8rem' }}
                >
                  + Ajouter une formation
                </button>
              </div>
              <div style={{ display: 'grid', gap: '12px' }}>
                {educations.map((ed, idx) => (
                  <div key={idx} style={{ padding: '16px', borderRadius: '16px', background: 'var(--bg-tertiary)', border: '1px solid var(--border-subtle)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px', alignItems: 'center' }}>
                    <input
                      value={ed.degree}
                      onChange={(e) => setEducations(educations.map((item, i) => (i === idx ? { ...item, degree: e.target.value } : item)))}
                      placeholder="Diplôme (ex : Cycle Ingénieur)"
                      style={inputStyle}
                    />
                    <input
                      value={ed.institution}
                      onChange={(e) => setEducations(educations.map((item, i) => (i === idx ? { ...item, institution: e.target.value } : item)))}
                      placeholder="École / Université"
                      style={inputStyle}
                    />
                    <button
                      type="button"
                      onClick={() => setEducations(educations.filter((_, i) => i !== idx))}
                      style={{ background: 'transparent', border: 'none', color: '#DC2626', fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer', justifySelf: 'end' }}
                    >
                      Supprimer
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <button type="button" onClick={() => setStep(2)} style={secondaryBtnStyle}>
                ← Précédent
              </button>
              <button type="button" onClick={() => setStep(4)} style={primaryBtnStyle}>
                Suivant : Préférences &amp; Discrétion →
              </button>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* STEP 4: PREFERENCES & MODE DISCRET                               */}
        {/* ================================================================ */}
        {step === 4 && (
          <div>
            <div style={{ marginBottom: '26px' }}>
              <h2 style={stepTitleStyle}>Préférences &amp; Mode Discret</h2>
              <p style={stepSubStyle}>
                Personnalisez les types d&apos;opportunités recherchées et votre niveau de confidentialité.
              </p>
            </div>

            <div style={{ marginBottom: '24px' }}>
              <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)', marginBottom: '10px' }}>
                Contrats recherchés
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {[
                  { id: 'cdi', label: 'CDI' },
                  { id: 'stage', label: 'Stage / PFE' },
                  { id: 'alternance', label: 'Alternance' },
                  { id: 'cdd', label: 'CDD' },
                  { id: 'freelance', label: 'Freelance' },
                ].map((c) => {
                  const active = desiredContracts.includes(c.id)
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => toggleItem(desiredContracts, c.id, setDesiredContracts)}
                      style={chipBtnStyle(active)}
                    >
                      {c.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div style={{ marginBottom: '24px' }}>
              <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)', marginBottom: '10px' }}>
                Mode de travail souhaité
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {[
                  { id: 'remote', label: 'Télétravail' },
                  { id: 'hybrid', label: 'Hybride' },
                  { id: 'on_site', label: 'Présentiel' },
                ].map((m) => {
                  const active = desiredWorkModes.includes(m.id)
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => toggleItem(desiredWorkModes, m.id, setDesiredWorkModes)}
                      style={chipBtnStyle(active)}
                    >
                      {m.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div style={{ marginBottom: '28px', maxWidth: '340px' }}>
              <label style={fieldLabelStyle}>
                <span>Disponibilité</span>
                <select value={availability} onChange={(e) => setAvailability(e.target.value as any)} style={inputStyle}>
                  <option value="immediately">Immédiate</option>
                  <option value="one_month">Sous 1 mois</option>
                  <option value="three_months">Sous 3 mois</option>
                </select>
              </label>
            </div>

            {/* Mode Discret Card */}
            <div
              style={{
                padding: '22px 24px',
                borderRadius: '20px',
                background: ghostMode ? 'rgba(16, 185, 129, 0.08)' : 'var(--bg-tertiary)',
                border: `1.5px solid ${ghostMode ? '#10B981' : 'var(--border-default)'}`,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '18px',
                flexWrap: 'wrap',
                marginBottom: '30px',
              }}
            >
              <div style={{ flex: 1, minWidth: '240px' }}>
                <div style={{ fontWeight: 800, fontSize: '1.02rem', color: 'var(--text-primary)', marginBottom: '4px' }}>
                  Mode Discret : {ghostMode ? 'Activé (recommandé)' : 'Désactivé'}
                </div>
                <div style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                  {ghostMode
                    ? 'Votre nom, votre photo et vos coordonnées restent masqués côté serveur jusqu’à votre accord explicite.'
                    : 'Votre profil complet est visible directement par les entreprises vérifiées et le réseau.'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGhostMode(!ghostMode)}
                style={ghostMode ? secondaryBtnStyle : primaryBtnStyle}
              >
                {ghostMode ? 'Passer en public' : 'Activer Mode Discret'}
              </button>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <button type="button" onClick={() => setStep(3)} style={secondaryBtnStyle}>
                ← Précédent
              </button>
              <button type="button" onClick={() => setStep(5)} style={primaryBtnStyle}>
                Suivant : Vérification finale →
              </button>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* STEP 5: ACTIVATION SUMMARY                                       */}
        {/* ================================================================ */}
        {step === 5 && (
          <div style={{ textAlign: 'center', maxWidth: '580px', margin: '0 auto' }}>
            <div
              style={{
                width: '76px',
                height: '76px',
                borderRadius: '50%',
                background: 'var(--text-primary)',
                color: 'var(--bg-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '1.5rem',
                fontWeight: 800,
                margin: '0 auto 18px',
                overflow: 'hidden',
                border: '2px solid var(--accent-warm)',
              }}
            >
              {avatarPreview ? (
                <img src={avatarPreview} alt="Avatar" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                initials
              )}
            </div>

            <h2 style={{ margin: '0 0 10px', fontSize: 'clamp(1.7rem, 3.2vw, 2.3rem)', fontWeight: 800, color: 'var(--text-primary)' }}>
              Votre profil est prêt,{' '}
              <span style={{ fontFamily: "'Instrument Serif', Georgia, serif", fontStyle: 'italic', fontWeight: 400, color: 'var(--accent-warm)' }}>
                {firstName || 'bienvenue'}.
              </span>
            </h2>
            <p style={{ margin: '0 0 28px', fontSize: '0.96rem', color: 'var(--text-secondary)', lineHeight: 1.65 }}>
              Dès l&apos;activation, vos recommandations d&apos;offres, votre veille automatique et votre réseau professionnel seront prêts.
            </p>

            <div
              style={{
                padding: '22px 24px',
                borderRadius: '20px',
                background: 'var(--bg-tertiary)',
                border: '1px solid var(--border-default)',
                textAlign: 'left',
                display: 'grid',
                gap: '10px',
                marginBottom: '30px',
                fontSize: '0.9rem',
              }}
            >
              <div style={summaryRowStyle}>
                <span style={{ color: 'var(--text-muted)' }}>Identité</span>
                <strong style={{ color: 'var(--text-primary)' }}>{firstName} {lastName}</strong>
              </div>
              <div style={summaryRowStyle}>
                <span style={{ color: 'var(--text-muted)' }}>Titre ciblé</span>
                <strong style={{ color: 'var(--accent-warm)' }}>{headline || 'À compléter'}</strong>
              </div>
              <div style={summaryRowStyle}>
                <span style={{ color: 'var(--text-muted)' }}>Localisation</span>
                <strong style={{ color: 'var(--text-primary)' }}>{[currentCity, currentCountry].filter(Boolean).join(', ') || 'Maroc'}</strong>
              </div>
              <div style={summaryRowStyle}>
                <span style={{ color: 'var(--text-muted)' }}>Compétences &amp; parcours</span>
                <strong style={{ color: 'var(--text-primary)' }}>{skills.length} compétences &middot; {experiences.length} exp. &middot; {educations.length} form.</strong>
              </div>
              <div style={summaryRowStyle}>
                <span style={{ color: 'var(--text-muted)' }}>Confidentialité</span>
                <strong style={{ color: ghostMode ? '#047857' : 'var(--text-primary)' }}>
                  {ghostMode ? 'Mode Discret actif' : 'Profil public'}
                </strong>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <button type="button" onClick={() => setStep(4)} style={secondaryBtnStyle}>
                ← Modifier
              </button>
              <button type="button" onClick={handleFinalize} disabled={saving} style={{ ...primaryBtnStyle, padding: '14px 32px' }}>
                {saving ? 'Activation en cours...' : 'Activer mon espace →'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

const stepTitleStyle: React.CSSProperties = {
  margin: '0 0 6px',
  fontSize: '1.65rem',
  fontWeight: 800,
  letterSpacing: '-0.025em',
  color: 'var(--text-primary)',
}

const stepSubStyle: React.CSSProperties = {
  margin: 0,
  fontSize: '0.94rem',
  lineHeight: 1.6,
  color: 'var(--text-secondary)',
}

const fieldLabelStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '6px',
  fontSize: '0.8rem',
  fontWeight: 700,
  color: 'var(--text-secondary)',
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '11px 14px',
  borderRadius: '12px',
  background: 'var(--bg-tertiary)',
  border: '1px solid var(--border-default)',
  color: 'var(--text-primary)',
  fontSize: '0.9rem',
  outline: 'none',
}

const primaryBtnStyle: React.CSSProperties = {
  padding: '12px 24px',
  borderRadius: '12px',
  background: 'var(--text-primary)',
  color: 'var(--bg-primary)',
  border: 'none',
  fontWeight: 700,
  fontSize: '0.9rem',
  cursor: 'pointer',
}

const secondaryBtnStyle: React.CSSProperties = {
  padding: '11px 20px',
  borderRadius: '12px',
  background: 'var(--bg-tertiary)',
  color: 'var(--text-primary)',
  border: '1px solid var(--border-default)',
  fontWeight: 700,
  fontSize: '0.88rem',
  cursor: 'pointer',
}

const chipBtnStyle = (active: boolean): React.CSSProperties => ({
  padding: '9px 16px',
  borderRadius: '999px',
  border: active ? '1px solid var(--text-primary)' : '1px solid var(--border-default)',
  background: active ? 'var(--text-primary)' : 'var(--bg-tertiary)',
  color: active ? 'var(--bg-primary)' : 'var(--text-secondary)',
  fontWeight: 700,
  fontSize: '0.84rem',
  cursor: 'pointer',
})

const summaryRowStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: '12px',
}
