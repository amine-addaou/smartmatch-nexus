'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { SectionHeader, SurfaceCard, StatusBadge, EmptyState } from '@/components/ui'

type TabKey = 'radar' | 'job_intel' | 'cv_intel' | 'interview' | 'roadmap'

export default function CareerIntelligencePage() {
  const [tab, setTab] = useState<TabKey>('radar')
  const [unauth, setUnauth] = useState(false)

  // Radar
  const [radarQuery, setRadarQuery] = useState('')
  const [radarItems, setRadarItems] = useState<any[]>([])
  const [radarLoading, setRadarLoading] = useState(true)

  // Job Intel A-H
  const [jobTitle, setJobTitle] = useState('')
  const [jobCompany, setJobCompany] = useState('')
  const [jobDesc, setJobDesc] = useState('')
  const [jobReqSkills, setJobReqSkills] = useState('')
  const [jobIntel, setJobIntel] = useState<any>(null)
  const [jobIntelLoading, setJobIntelLoading] = useState(false)

  // CV Intel
  const [cvIntel, setCvIntel] = useState<any>(null)
  const [cvLoading, setCvLoading] = useState(false)

  // Interview STAR
  const [intRole, setIntRole] = useState('Ingénieur Fullstack TypeScript')
  const [intAnswer, setIntAnswer] = useState('')
  const [intResult, setIntResult] = useState<any>(null)
  const [intLoading, setIntLoading] = useState(false)

  // Roadmap + Market
  const [roadRole, setRoadRole] = useState('Architecte Cybersécurité & Cloud')
  const [roadSkills, setRoadSkills] = useState('Kubernetes, Zero Trust, Terraform, OAuth2')
  const [roadmap, setRoadmap] = useState<any>(null)
  const [market, setMarket] = useState<any>(null)

  const loadRadar = async (q = '') => {
    setRadarLoading(true)
    try {
      const res = await fetch(`/api/v1/intelligence/radar${q ? `?q=${encodeURIComponent(q)}` : ''}`, {
        credentials: 'include',
      })
      if (res.status === 401) {
        setUnauth(true)
        return
      }
      if (res.ok) {
        const d = await res.json()
        setRadarItems(d.data?.items || [])
      }
    } finally {
      setRadarLoading(false)
    }
  }

  useEffect(() => {
    loadRadar()
    fetch('/api/v1/intelligence/market-insights', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.success) setMarket(d.data)
      })
      .catch(() => {})
  }, [])

  const runJobIntel = async (e: React.FormEvent) => {
    e.preventDefault()
    setJobIntelLoading(true)
    try {
      const res = await fetch('/api/v1/intelligence/job-intelligence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          title: jobTitle,
          companyName: jobCompany || undefined,
          description: jobDesc,
          requiredSkills: jobReqSkills
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      })
      if (res.ok) {
        const d = await res.json()
        setJobIntel(d.data)
      }
    } finally {
      setJobIntelLoading(false)
    }
  }

  const runCvIntel = async () => {
    setCvLoading(true)
    try {
      const res = await fetch('/api/v1/intelligence/cv-intelligence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({}),
      })
      if (res.ok) {
        const d = await res.json()
        setCvIntel(d.data)
      }
    } finally {
      setCvLoading(false)
    }
  }

  const runInterviewPrep = async () => {
    setIntLoading(true)
    try {
      const res = await fetch('/api/v1/intelligence/interview-prep', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          jobTitle: intRole,
          candidateAnswer: intAnswer.trim() || undefined,
        }),
      })
      if (res.ok) {
        const d = await res.json()
        setIntResult(d.data)
      }
    } finally {
      setIntLoading(false)
    }
  }

  const runRoadmap = async () => {
    const res = await fetch('/api/v1/intelligence/career-roadmap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        targetRole: roadRole,
        targetSkills: roadSkills.split(',').map((s) => s.trim()).filter(Boolean),
        timeframeWeeks: 12,
      }),
    })
    if (res.ok) {
      const d = await res.json()
      setRoadmap(d.data)
    }
  }

  return (
    <div style={{ maxWidth: '1220px', margin: '0 auto', padding: '44px 24px 80px' }}>
      <SectionHeader
        badge="CAREER INTELLIGENCE SUITE"
        badgeTone="cyan"
        title="Intelligence de Carrière & Smart Job Radar"
        subtitle="Explorez des offres dédupliquées en direct, analysez n’importe quelle fiche de poste (axes A–H), optimisez votre CV et préparez vos entretiens STAR."
      />

      {unauth ? (
        <EmptyState
          title="Connectez-vous pour personnaliser votre intelligence carrière"
          description="Vos analyses s’appuient directement sur votre CV parsé et vos compétences réelles."
          actionHref="/login"
          actionLabel="Se connecter"
        />
      ) : (
        <>
          {/* Navigation par onglets */}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '26px' }}>
            {[
              { id: 'radar', label: 'Smart Job Radar' },
              { id: 'job_intel', label: 'Analyse Offre A–H' },
              { id: 'cv_intel', label: 'CV Intelligence' },
              { id: 'interview', label: 'Coach Entretien STAR' },
              { id: 'roadmap', label: 'Roadmap & Marché' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as TabKey)}
                className={tab === item.id ? 'btn btn-primary' : 'btn btn-secondary'}
                style={{ padding: '9px 16px', fontSize: '0.84rem' }}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* TAB 1: SMART JOB RADAR */}
          {tab === 'radar' && (
            <div style={{ display: 'grid', gap: '18px' }}>
              <SurfaceCard padding="20px">
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    loadRadar(radarQuery)
                  }}
                  style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}
                >
                  <input
                    type="search"
                    value={radarQuery}
                    onChange={(e) => setRadarQuery(e.target.value)}
                    placeholder="Mot-clé métier, stack ou compétence..."
                    style={{
                      flex: 1,
                      minWidth: '240px',
                      padding: '10px 14px',
                      borderRadius: '10px',
                      background: 'var(--bg-tertiary)',
                      border: '1px solid var(--border-default)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <button type="submit" className="btn btn-primary">
                    Actualiser le Radar
                  </button>
                </form>
              </SurfaceCard>

              {radarLoading ? (
                <SurfaceCard><p style={{ margin: 0, color: 'var(--text-secondary)' }}>Agrégation et déduplication des sources en cours...</p></SurfaceCard>
              ) : radarItems.length === 0 ? (
                <EmptyState
                  title="Aucune offre remontée pour ce filtre"
                  description="Essayez un autre mot-clé ou complétez vos compétences dans votre profil candidat."
                  actionHref="/candidate/cv"
                  actionLabel="Mettre à jour mon CV"
                />
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '16px' }}>
                  {radarItems.map((item) => (
                    <SurfaceCard key={item.id} padding="22px">
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', marginBottom: '10px', flexWrap: 'wrap' }}>
                        <StatusBadge tone="cyan">{item.freshnessLabel}</StatusBadge>
                        {typeof item.fitScore === 'number' && (
                          <StatusBadge tone="emerald">Fit estimé {item.fitScore}%</StatusBadge>
                        )}
                      </div>
                      <h3 style={{ margin: '0 0 6px', fontSize: '1.08rem', fontWeight: 800 }}>{item.title}</h3>
                      <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '12px' }}>
                        {item.companyName} · {item.city} · Source : {item.source}
                      </div>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '14px' }}>
                        {(item.skills || []).slice(0, 5).map((sk: string) => (
                          <StatusBadge key={sk} tone="neutral">{sk}</StatusBadge>
                        ))}
                      </div>
                      {String(item.applyUrl || '').startsWith('http') ? (
                        <a href={item.applyUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--cyan)', fontWeight: 700, fontSize: '0.84rem', textDecoration: 'none' }}>
                          Ouvrir l&apos;offre externe &nearr;
                        </a>
                      ) : (
                        <Link href={item.applyUrl || '/jobs'} style={{ color: 'var(--cyan)', fontWeight: 700, fontSize: '0.84rem', textDecoration: 'none' }}>
                          Voir sur Nexus &rarr;
                        </Link>
                      )}
                    </SurfaceCard>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: JOB INTELLIGENCE A-H */}
          {tab === 'job_intel' && (
            <div style={{ display: 'grid', gap: '20px' }}>
              <SurfaceCard>
                <form onSubmit={runJobIntel} style={{ display: 'grid', gap: '14px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                    <input
                      required
                      type="text"
                      value={jobTitle}
                      onChange={(e) => setJobTitle(e.target.value)}
                      placeholder="Titre du poste (ex: Ingénieur DevSecOps)"
                      style={{ padding: '10px 12px', borderRadius: '10px', background: 'var(--bg-tertiary)', border: '1px solid var(--border-default)', color: 'var(--text-primary)' }}
                    />
                    <input
                      type="text"
                      value={jobCompany}
                      onChange={(e) => setJobCompany(e.target.value)}
                      placeholder="Entreprise (optionnel)"
                      style={{ padding: '10px 12px', borderRadius: '10px', background: 'var(--bg-tertiary)', border: '1px solid var(--border-default)', color: 'var(--text-primary)' }}
                    />
                    <input
                      type="text"
                      value={jobReqSkills}
                      onChange={(e) => setJobReqSkills(e.target.value)}
                      placeholder="Compétences requises (virgules)"
                      style={{ padding: '10px 12px', borderRadius: '10px', background: 'var(--bg-tertiary)', border: '1px solid var(--border-default)', color: 'var(--text-primary)' }}
                    />
                  </div>
                  <textarea
                    required
                    rows={5}
                    value={jobDesc}
                    onChange={(e) => setJobDesc(e.target.value)}
                    placeholder="Collez ici la description de l'offre à décrypter..."
                    style={{ padding: '12px', borderRadius: '10px', background: 'var(--bg-tertiary)', border: '1px solid var(--border-default)', color: 'var(--text-primary)' }}
                  />
                  <div>
                    <button type="submit" disabled={jobIntelLoading} className="btn btn-primary">
                      {jobIntelLoading ? 'Analyse en cours...' : 'Lancer l’analyse A–H'}
                    </button>
                  </div>
                </form>
              </SurfaceCard>

              {jobIntel && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px' }}>
                  {(jobIntel.axes || []).map((ax: any) => (
                    <SurfaceCard key={ax.code} padding="20px">
                      <StatusBadge tone="violet">Axe {ax.code}</StatusBadge>
                      <h3 style={{ margin: '10px 0 6px', fontSize: '1rem', fontWeight: 800 }}>{ax.title}</h3>
                      <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>{ax.summary}</p>
                    </SurfaceCard>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: CV INTELLIGENCE */}
          {tab === 'cv_intel' && (
            <div style={{ display: 'grid', gap: '20px' }}>
              <SurfaceCard accent="violet">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                  <div>
                    <h2 style={{ margin: '0 0 6px', fontSize: '1.2rem', fontWeight: 800 }}>
                      Diagnostic autour de votre CV parsé
                    </h2>
                    <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                      Le parseur CV reste intact : cette couche évalue vos données extraites réelles sans altérer vos documents.
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: '10px' }}>
                    <Link href="/candidate/cv" className="btn btn-secondary" style={{ textDecoration: 'none' }}>
                      Gérer mes CV
                    </Link>
                    <button type="button" onClick={runCvIntel} disabled={cvLoading} className="btn btn-primary">
                      {cvLoading ? 'Diagnostic...' : 'Auditer mon CV'}
                    </button>
                  </div>
                </div>
              </SurfaceCard>

              {cvIntel && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
                  <SurfaceCard>
                    <StatusBadge tone="cyan">Score ATS &amp; Structure</StatusBadge>
                    <div style={{ fontSize: '2.4rem', fontWeight: 900, color: 'var(--cyan)', margin: '10px 0' }}>
                      {cvIntel.atsReadinessScore}/100
                    </div>
                    <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                      Statut document : {cvIntel.cvStatus}
                    </p>
                  </SurfaceCard>
                  <SurfaceCard>
                    <StatusBadge tone="emerald">Points forts vérifiés</StatusBadge>
                    <ul style={{ margin: '12px 0 0', paddingLeft: '18px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                      {(cvIntel.strengths || []).map((s: string, i: number) => <li key={i}>{s}</li>)}
                    </ul>
                  </SurfaceCard>
                  <SurfaceCard>
                    <StatusBadge tone="amber">Axes d&apos;amélioration</StatusBadge>
                    <ul style={{ margin: '12px 0 0', paddingLeft: '18px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                      {(cvIntel.gaps || []).map((g: string, i: number) => <li key={i}>{g}</li>)}
                    </ul>
                  </SurfaceCard>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: INTERVIEW PREP */}
          {tab === 'interview' && (
            <div style={{ display: 'grid', gap: '20px' }}>
              <SurfaceCard>
                <div style={{ display: 'grid', gap: '12px' }}>
                  <input
                    type="text"
                    value={intRole}
                    onChange={(e) => setIntRole(e.target.value)}
                    placeholder="Poste ciblé"
                    style={{ padding: '10px 12px', borderRadius: '10px', background: 'var(--bg-tertiary)', border: '1px solid var(--border-default)', color: 'var(--text-primary)' }}
                  />
                  <textarea
                    rows={4}
                    value={intAnswer}
                    onChange={(e) => setIntAnswer(e.target.value)}
                    placeholder="Optionnel : rédigez votre réponse STAR à évaluer (Situation, Tâche, Action, Résultat)..."
                    style={{ padding: '12px', borderRadius: '10px', background: 'var(--bg-tertiary)', border: '1px solid var(--border-default)', color: 'var(--text-primary)' }}
                  />
                  <div>
                    <button type="button" onClick={runInterviewPrep} disabled={intLoading} className="btn btn-primary">
                      {intLoading ? 'Génération...' : intAnswer.trim() ? 'Évaluer ma réponse STAR' : 'Générer questions d’entretien'}
                    </button>
                  </div>
                </div>
              </SurfaceCard>

              {intResult?.answerFeedback && (
                <SurfaceCard accent="emerald">
                  <StatusBadge tone="emerald">Note STAR : {intResult.answerFeedback.scoreOutOf10}/10</StatusBadge>
                  <p style={{ margin: '10px 0 6px', fontWeight: 700 }}>Points positifs :</p>
                  <ul style={{ margin: '0 0 10px', paddingLeft: '18px', color: 'var(--text-secondary)' }}>
                    {(intResult.answerFeedback.strengths || []).map((s: string, i: number) => <li key={i}>{s}</li>)}
                  </ul>
                  <p style={{ margin: '0 0 6px', fontWeight: 700 }}>Pistes d&apos;amélioration :</p>
                  <ul style={{ margin: 0, paddingLeft: '18px', color: 'var(--text-secondary)' }}>
                    {(intResult.answerFeedback.improvements || []).map((s: string, i: number) => <li key={i}>{s}</li>)}
                  </ul>
                </SurfaceCard>
              )}

              {Array.isArray(intResult?.questions) && intResult.questions.length > 0 && (
                <div style={{ display: 'grid', gap: '12px' }}>
                  {intResult.questions.map((q: any, i: number) => (
                    <SurfaceCard key={i} padding="20px">
                      <StatusBadge tone="cyan">{q.category}</StatusBadge>
                      <h3 style={{ margin: '10px 0 6px', fontSize: '1.05rem', fontWeight: 800 }}>{q.question}</h3>
                      <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                        Attente recruteur : {q.whatRecruitersLookFor}
                      </p>
                    </SurfaceCard>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: ROADMAP & MARKET */}
          {tab === 'roadmap' && (
            <div style={{ display: 'grid', gap: '20px' }}>
              <SurfaceCard>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '12px', marginBottom: '12px' }}>
                  <input
                    type="text"
                    value={roadRole}
                    onChange={(e) => setRoadRole(e.target.value)}
                    placeholder="Objectif de carrière"
                    style={{ padding: '10px 12px', borderRadius: '10px', background: 'var(--bg-tertiary)', border: '1px solid var(--border-default)', color: 'var(--text-primary)' }}
                  />
                  <input
                    type="text"
                    value={roadSkills}
                    onChange={(e) => setRoadSkills(e.target.value)}
                    placeholder="Compétences visées (virgules)"
                    style={{ padding: '10px 12px', borderRadius: '10px', background: 'var(--bg-tertiary)', border: '1px solid var(--border-default)', color: 'var(--text-primary)' }}
                  />
                </div>
                <button type="button" onClick={runRoadmap} className="btn btn-primary">
                  Générer ma feuille de route 12 semaines
                </button>
              </SurfaceCard>

              {roadmap && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
                  {(roadmap.phases || []).map((ph: any, idx: number) => (
                    <SurfaceCard key={idx} padding="20px" accent="cyan">
                      <StatusBadge tone="cyan">{ph.phase}</StatusBadge>
                      <h3 style={{ margin: '10px 0 8px', fontSize: '1.05rem', fontWeight: 800 }}>{ph.focus}</h3>
                      <ul style={{ margin: 0, paddingLeft: '18px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                        {(ph.deliverables || []).map((d: string, j: number) => <li key={j}>{d}</li>)}
                      </ul>
                    </SurfaceCard>
                  ))}
                </div>
              )}

              {market && (
                <SurfaceCard>
                  <StatusBadge tone="neutral">Tendances Marché Réelles (Base Nexus)</StatusBadge>
                  <h2 style={{ margin: '10px 0 8px', fontSize: '1.15rem', fontWeight: 800 }}>
                    Échantillon actif : {market.sampleSize} offre(s) publiée(s)
                  </h2>
                  <p style={{ margin: '0 0 12px', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                    {market.limitationNote}
                  </p>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {(market.topSkills || []).map((s: any) => (
                      <StatusBadge key={s.skill} tone="violet">{s.skill} ({s.count})</StatusBadge>
                    ))}
                  </div>
                </SurfaceCard>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
