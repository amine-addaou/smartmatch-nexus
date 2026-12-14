'use client'

import { useState, useRef } from 'react'
import Link from 'next/link'

interface RecommendedJob {
  id: string
  title: string
  company: string
  location: string
  contractType?: string
  workMode?: string
  source?: string
}

interface AuditResult {
  fileName: string
  atsScore: number
  detectedRole: string
  executiveSummary: string
  skills: string[]
  strengths: string[]
  improvements: string[]
  missingKeywords: string[]
  recommendedJobs: RecommendedJob[]
  provider?: string
  model?: string
  durationMs?: number
}

export default function PublicAnalyzeCvPage() {
  const [mode, setMode] = useState<'file' | 'text'>('file')
  const [file, setFile] = useState<File | null>(null)
  const [cvText, setCvText] = useState('')
  const [targetRole, setTargetRole] = useState('')
  const [city, setCity] = useState('')
  const [loading, setLoading] = useState(false)
  const [stepLabel, setStepLabel] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<AuditResult | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setResult(null)

    if (mode === 'file' && !file) {
      setError('Sélectionnez un fichier CV (PDF, DOCX ou TXT) ou passez à l’onglet texte.')
      return
    }
    if (mode === 'text' && cvText.trim().length < 40) {
      setError('Collez au moins quelques lignes de votre CV pour lancer l’analyse.')
      return
    }

    setLoading(true)
    setStepLabel('Lecture du document et extraction des compétences...')

    const timer = setTimeout(() => {
      setStepLabel('Audit intelligent et recherche d’offres compatibles...')
    }, 1500)

    try {
      let res: Response
      if (mode === 'file' && file) {
        const formData = new FormData()
        formData.append('file', file)
        if (targetRole.trim()) formData.append('targetRole', targetRole.trim())
        if (city.trim()) formData.append('city', city.trim())
        res = await fetch('/api/v1/public/analyze-cv', { method: 'POST', body: formData })
      } else {
        res = await fetch('/api/v1/public/analyze-cv', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            cvText: cvText.trim(),
            targetRole: targetRole.trim() || undefined,
            city: city.trim() || undefined,
          }),
        })
      }

      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.success) {
        throw new Error(
          json?.error?.message ||
            (res.status >= 500
              ? 'Le serveur d’analyse IA redémarre ou est temporairement indisponible. Réessayez dans quelques secondes.'
              : 'Erreur lors de l’analyse du CV.')
        )
      }
      setResult(json.data)
    } catch (err: any) {
      setError(err.message || 'Impossible de contacter le service d’analyse.')
    } finally {
      clearTimeout(timer)
      setLoading(false)
      setStepLabel('')
    }
  }

  const ringCirc = 2 * Math.PI * 42
  const ringOffset = result ? ringCirc * (1 - result.atsScore / 100) : ringCirc

  return (
    <div
      style={{
        minHeight: 'calc(100vh - 64px)',
        padding: '52px 20px 92px',
        background:
          'radial-gradient(60% 45% at 85% 8%, rgba(229, 195, 123, 0.15), transparent 68%), var(--bg-primary)',
      }}
    >
      <div style={{ maxWidth: '1040px', margin: '0 auto' }}>
        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: '38px' }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '6px 14px',
              borderRadius: '999px',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-default)',
              fontSize: '0.76rem',
              fontWeight: 700,
              color: 'var(--accent-warm)',
              marginBottom: '16px',
            }}
          >
            Accès libre &middot; Sans inscription &middot; Analyse éphémère confidentielle
          </div>

          <h1
            style={{
              margin: '0 auto 14px',
              maxWidth: '720px',
              fontSize: 'clamp(2.1rem, 4.2vw, 3.35rem)',
              fontWeight: 800,
              lineHeight: 1.06,
              letterSpacing: '-0.035em',
              color: 'var(--text-primary)',
            }}
          >
            Analysez votre CV en{' '}
            <span style={{ fontFamily: "'Instrument Serif', Georgia, serif", fontStyle: 'italic', fontWeight: 400, color: 'var(--accent-warm)' }}>
              quelques secondes.
            </span>
          </h1>

          <p style={{ margin: '0 auto', maxWidth: '600px', fontSize: '1.02rem', lineHeight: 1.68, color: 'var(--text-secondary)' }}>
            Obtenez un score de lisibilité, vos compétences clés, des recommandations concrètes par IA et des offres réelles adaptées — sans créer de compte et sans rien enregistrer.
          </p>
        </div>

        {/* Upload / Input Card */}
        <form
          onSubmit={handleAnalyze}
          style={{
            padding: '32px',
            borderRadius: '26px',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-default)',
            boxShadow: 'var(--shadow-lg)',
            marginBottom: '36px',
          }}
        >
          {/* Mode Switcher */}
          <div style={{ display: 'flex', gap: '8px', marginBottom: '22px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setMode('file')}
              style={{
                padding: '9px 18px',
                borderRadius: '10px',
                border: mode === 'file' ? '1px solid var(--text-primary)' : '1px solid var(--border-default)',
                background: mode === 'file' ? 'var(--text-primary)' : 'var(--bg-tertiary)',
                color: mode === 'file' ? 'var(--bg-primary)' : 'var(--text-secondary)',
                fontWeight: 700,
                fontSize: '0.84rem',
                cursor: 'pointer',
              }}
            >
              Importer un fichier (PDF / DOCX)
            </button>
            <button
              type="button"
              onClick={() => setMode('text')}
              style={{
                padding: '9px 18px',
                borderRadius: '10px',
                border: mode === 'text' ? '1px solid var(--text-primary)' : '1px solid var(--border-default)',
                background: mode === 'text' ? 'var(--text-primary)' : 'var(--bg-tertiary)',
                color: mode === 'text' ? 'var(--bg-primary)' : 'var(--text-secondary)',
                fontWeight: 700,
                fontSize: '0.84rem',
                cursor: 'pointer',
              }}
            >
              Coller le texte du CV
            </button>
          </div>

          {mode === 'file' ? (
            <div
              onClick={() => fileInputRef.current?.click()}
              style={{
                padding: '36px 24px',
                borderRadius: '18px',
                border: '1.5px dashed var(--border-strong)',
                background: 'var(--bg-tertiary)',
                textAlign: 'center',
                cursor: 'pointer',
                marginBottom: '20px',
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                style={{ display: 'none' }}
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
              <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                {file ? `Fichier prêt : ${file.name}` : 'Cliquez pour sélectionner votre CV (PDF, DOCX ou TXT)'}
              </div>
              <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                Taille max 5 Mo &middot; Traitement instantané en mémoire, aucune donnée stockée
              </div>
            </div>
          ) : (
            <textarea
              value={cvText}
              onChange={(e) => setCvText(e.target.value)}
              rows={7}
              placeholder="Collez ici votre résumé, expériences, compétences et formation..."
              style={{
                width: '100%',
                padding: '14px 16px',
                borderRadius: '14px',
                border: '1px solid var(--border-default)',
                background: 'var(--bg-input)',
                color: 'var(--text-primary)',
                fontSize: '0.92rem',
                lineHeight: 1.6,
                resize: 'vertical',
                marginBottom: '20px',
              }}
            />
          )}

          {/* Optional Target Role & City */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px', marginBottom: '22px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                Poste visé (optionnel)
              </label>
              <input
                type="text"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="Ex. Développeur Full-Stack, Analyste Data..."
                style={{
                  width: '100%',
                  padding: '11px 14px',
                  borderRadius: '11px',
                  border: '1px solid var(--border-default)',
                  background: 'var(--bg-input)',
                  color: 'var(--text-primary)',
                  fontSize: '0.9rem',
                }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                Ville ou Remote (optionnel)
              </label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Ex. Casablanca, Rabat, Remote..."
                style={{
                  width: '100%',
                  padding: '11px 14px',
                  borderRadius: '11px',
                  border: '1px solid var(--border-default)',
                  background: 'var(--bg-input)',
                  color: 'var(--text-primary)',
                  fontSize: '0.9rem',
                }}
              />
            </div>
          </div>

          {error && (
            <div style={{ padding: '12px 15px', borderRadius: '11px', background: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.25)', color: '#DC2626', fontSize: '0.88rem', marginBottom: '18px' }}>
              {error}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              {loading ? stepLabel : 'Analyse intelligente instantanée · Résultat en quelques secondes'}
            </span>
            <button
              type="submit"
              disabled={loading}
              className="btn btn-primary"
              style={{ padding: '13px 26px', borderRadius: '12px', fontSize: '0.94rem', fontWeight: 700 }}
            >
              {loading ? 'Analyse en cours...' : 'Lancer l’analyse gratuite'}
            </button>
          </div>
        </form>

        {/* Results Dashboard */}
        {result && (
          <div style={{ display: 'grid', gap: '24px' }}>
            {/* Score & Summary */}
            <div
              style={{
                padding: '30px',
                borderRadius: '24px',
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-default)',
                boxShadow: 'var(--shadow-md)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '24px',
                flexWrap: 'wrap',
              }}
            >
              <div style={{ flex: 1, minWidth: '260px' }}>
                <div style={{ fontSize: '0.76rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--accent-warm)', marginBottom: '6px' }}>
                  Diagnostic intelligent SmartMatch
                </div>
                <h2 style={{ margin: '0 0 8px', fontSize: '1.6rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  {result.detectedRole}
                </h2>
                <p style={{ margin: '0 0 16px', fontSize: '0.95rem', lineHeight: 1.65, color: 'var(--text-secondary)' }}>
                  {result.executiveSummary}
                </p>
                {result.skills.length > 0 && (
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {result.skills.map((sk) => (
                      <span
                        key={sk}
                        style={{
                          padding: '4px 10px',
                          borderRadius: '8px',
                          background: 'var(--accent-soft)',
                          color: 'var(--accent-warm)',
                          fontSize: '0.78rem',
                          fontWeight: 700,
                        }}
                      >
                        {sk}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ position: 'relative', width: '108px', height: '108px', flexShrink: 0 }}>
                <svg width="108" height="108" viewBox="0 0 100 100" style={{ transform: 'rotate(-90deg)' }}>
                  <circle cx="50" cy="50" r="42" fill="none" stroke="var(--border-default)" strokeWidth="7" />
                  <circle
                    cx="50"
                    cy="50"
                    r="42"
                    fill="none"
                    stroke="var(--accent-warm)"
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray={ringCirc}
                    strokeDashoffset={ringOffset}
                  />
                </svg>
                <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                  <span style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-primary)' }}>{result.atsScore}%</span>
                  <span style={{ fontSize: '0.66rem', fontWeight: 700, color: 'var(--text-muted)' }}>Score CV</span>
                </div>
              </div>
            </div>

            {/* Strengths & Improvements */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '20px' }}>
              <div style={{ padding: '24px', borderRadius: '20px', background: 'var(--bg-secondary)', border: '1px solid var(--border-default)' }}>
                <h3 style={{ margin: '0 0 14px', fontSize: '1.05rem', fontWeight: 800, color: '#059669' }}>
                  Points forts détectés
                </h3>
                <ul style={{ margin: 0, paddingLeft: '18px', display: 'grid', gap: '10px', color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: 1.55 }}>
                  {result.strengths.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>

              <div style={{ padding: '24px', borderRadius: '20px', background: 'var(--bg-secondary)', border: '1px solid var(--border-default)' }}>
                <h3 style={{ margin: '0 0 14px', fontSize: '1.05rem', fontWeight: 800, color: 'var(--accent-warm)' }}>
                  Pistes d&apos;amélioration prioritaires
                </h3>
                <ul style={{ margin: 0, paddingLeft: '18px', display: 'grid', gap: '10px', color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: 1.55 }}>
                  {result.improvements.map((imp) => (
                    <li key={imp}>{imp}</li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Matching Live Jobs */}
            {result.recommendedJobs.length > 0 && (
              <div style={{ padding: '28px', borderRadius: '24px', background: 'var(--bg-secondary)', border: '1px solid var(--border-default)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '18px' }}>
                  <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    Offres réelles en lien avec votre profil
                  </h3>
                  <Link href="/jobs" style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--accent-warm)', textDecoration: 'none' }}>
                    Voir toutes les offres &rarr;
                  </Link>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '14px' }}>
                  {result.recommendedJobs.map((job) => (
                    <Link
                      key={job.id}
                      href={`/jobs?q=${encodeURIComponent(job.title)}`}
                      style={{
                        display: 'block',
                        padding: '18px',
                        borderRadius: '16px',
                        background: 'var(--bg-tertiary)',
                        border: '1px solid var(--border-subtle)',
                        textDecoration: 'none',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--accent-warm)', marginBottom: '4px' }}>
                        {job.company} &middot; {job.location}
                      </div>
                      <div style={{ fontSize: '0.96rem', fontWeight: 800, lineHeight: 1.35, marginBottom: '8px' }}>
                        {job.title}
                      </div>
                      <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                        Consulter l&apos;offre &rarr;
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {/* Save Profile CTA */}
            <div
              style={{
                padding: '28px 32px',
                borderRadius: '22px',
                background: 'var(--bg-tertiary)',
                border: '1px solid var(--border-default)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '18px',
                flexWrap: 'wrap',
              }}
            >
              <div>
                <h3 style={{ margin: '0 0 6px', fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Envie d&apos;aller plus loin ?
                </h3>
                <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                  Créez votre espace candidat gratuit pour sauvegarder ce profil, activer les alertes automatiques et vous entraîner aux entretiens.
                </p>
              </div>
              <Link href="/candidate/signup" className="btn btn-primary" style={{ padding: '12px 22px', borderRadius: '11px', textDecoration: 'none' }}>
                Sauvegarder mon profil gratuitement
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
