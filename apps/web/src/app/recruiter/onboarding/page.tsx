'use client'

// ==============================================================================
// SmartMatch Nexus — Recruiter Onboarding Journey (/recruiter/onboarding)
// 4 Steps:
// 1. Welcome -> 2. Company Profile -> 3. First Job Creation -> 4. Activation
// ==============================================================================

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { BrandLogo } from '@/components/BrandLogo'
import { useTranslation } from '@/lib/i18n'

export default function RecruiterOnboardingPage() {
  const { t } = useTranslation()
  const router = useRouter()

  const [step, setStep] = useState<number>(1)
  const totalSteps = 4

  // Company Details
  const [companyName, setCompanyName] = useState('TechNova Solutions')
  const [sector, setSector] = useState('Technologies, Logiciel & IA')
  const [website, setWebsite] = useState('https://technova.example.com')
  const [companySize, setCompanySize] = useState<'startup' | 'small' | 'medium' | 'large' | 'enterprise'>('medium')
  const [city, setCity] = useState('Casablanca')
  const [description, setDescription] = useState('Entreprise innovante spécialisée dans le développement de plateformes logicielles haut débit et solutions d\'intelligence artificielle.')

  // First Job Offer
  const [jobTitle, setJobTitle] = useState('Ingénieur Backend Node.js / TypeScript')
  const [jobDescription, setJobDescription] = useState('Nous recherchons un ingénieur backend autonome pour concevoir et faire évoluer des architectures distribuées basées sur Fastify, PostgreSQL et Redis.')
  const [requiredSkills, setRequiredSkills] = useState<string[]>(['Node.js', 'TypeScript', 'PostgreSQL', 'Docker'])
  const [newSkill, setNewSkill] = useState('')
  const [contractType, setContractType] = useState('cdi')
  const [workMode, setWorkMode] = useState('remote')
  const [salaryMin, setSalaryMin] = useState('60000')
  const [salaryMax, setSalaryMax] = useState('80000')

  const [loading, setLoading] = useState(false)
  const [createdJobId, setCreatedJobId] = useState<string | null>(null)

  const handleCreateCompany = async () => {
    setLoading(true)
    try {
      await fetch('/api/v1/recruiter/company', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: companyName,
          sector,
          website,
          size: companySize,
          city,
          description,
        }),
      })
    } catch (err) {
      console.warn('Création entreprise:', err)
    } finally {
      setLoading(false)
      setStep(3)
    }
  }

  const handleCreateJob = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/v1/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: jobTitle,
          description: jobDescription,
          contractType,
          workMode,
          city,
          salaryMin: Number(salaryMin),
          salaryMax: Number(salaryMax),
          requiredSkills: requiredSkills.map((s) => ({ name: s, level: 'intermediate', importance: 'required' })),
          status: 'published',
        }),
      })
      const data = await res.json()
      if (data.success && data.data?.id) {
        setCreatedJobId(data.data.id)
      }
    } catch (err) {
      console.warn('Création offre:', err)
    } finally {
      setLoading(false)
      setStep(4)
    }
  }

  return (
    <div className="container" style={{ padding: '40px 16px 80px', maxWidth: '840px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
        <BrandLogo size={38} showText={true} />
        <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
          Étape <strong style={{ color: '#A78BFA' }}>{step}</strong> sur {totalSteps}
        </div>
      </div>

      {/* Progress Bar */}
      <div style={{ width: '100%', height: '6px', background: 'var(--border-default)', borderRadius: '3px', marginBottom: '36px', overflow: 'hidden' }}>
        <div
          style={{
            width: `${(step / totalSteps) * 100}%`,
            height: '100%',
            background: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)',
            transition: 'width 0.4s ease',
          }}
        />
      </div>

      <div
        className="glass-panel"
        style={{
          padding: '40px',
          borderRadius: '24px',
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-default)',
          boxShadow: 'var(--shadow-xl)',
        }}
      >
        {/* ================================================================== */}
        {/* STEP 1: BIENVENUE RECRUTEUR */}
        {/* ================================================================== */}
        {step === 1 && (
          <div style={{ textAlign: 'center', padding: '20px 0' }}>
            <div style={{ fontSize: '3rem', marginBottom: '16px' }}>🏢</div>
            <h1 style={{ fontSize: '2.1rem', fontWeight: 900, color: 'var(--text-primary)', marginBottom: '14px' }}>
              Activez le recrutement Zero-Search
            </h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '1.05rem', lineHeight: 1.6, maxWidth: '620px', margin: '0 auto 36px' }}>
              Configurez la fiche de votre entreprise et publiez votre première offre. Le moteur vectoriel souverain identifiera immédiatement les meilleurs talents disponibles.
            </p>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: '16px',
                textAlign: 'left',
                marginBottom: '40px',
              }}
            >
              <div style={{ padding: '18px', borderRadius: '16px', background: 'var(--bg-input)', border: '1px solid var(--border-default)' }}>
                <div style={{ fontSize: '1.4rem', marginBottom: '8px' }}>🎯</div>
                <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.92rem', marginBottom: '4px' }}>Matching Hybride</div>
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>Similarité sémantique pgvector + respect strict des critères.</div>
              </div>

              <div style={{ padding: '18px', borderRadius: '16px', background: 'var(--bg-input)', border: '1px solid var(--border-default)' }}>
                <div style={{ fontSize: '1.4rem', marginBottom: '8px' }}>⚖️</div>
                <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.92rem', marginBottom: '4px' }}>Zéro Biais Cognitif</div>
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>Évaluez les compétences pures avant la demande de contact.</div>
              </div>

              <div style={{ padding: '18px', borderRadius: '16px', background: 'var(--bg-input)', border: '1px solid var(--border-default)' }}>
                <div style={{ fontSize: '1.4rem', marginBottom: '8px' }}>⚡</div>
                <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.92rem', marginBottom: '4px' }}>Gain de Temps</div>
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>Plus de tri manuel de centaines de CV inadaptés.</div>
              </div>
            </div>

            <button
              onClick={() => setStep(2)}
              className="btn btn-primary"
              style={{
                padding: '14px 44px',
                fontSize: '1rem',
                fontWeight: 800,
                background: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)',
              }}
            >
              Configurer mon entreprise →
            </button>
          </div>
        )}

        {/* ================================================================== */}
        {/* STEP 2: PROFIL ENTREPRISE */}
        {/* ================================================================== */}
        {step === 2 && (
          <div>
            <h2 style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '8px' }}>
              Fiche de l'entreprise
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', marginBottom: '28px' }}>
              Ces détails permettent d'attirer et d'inspirer confiance aux candidats qualifiés.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                <div>
                  <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                    Nom de l'entreprise <span style={{ color: '#EF4444' }}>*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className="form-input"
                    style={{ width: '100%', padding: '12px 14px', borderRadius: '12px', background: 'var(--bg-input)', color: 'var(--text-primary)' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                    Secteur d'activité
                  </label>
                  <input
                    type="text"
                    value={sector}
                    onChange={(e) => setSector(e.target.value)}
                    className="form-input"
                    style={{ width: '100%', padding: '12px 14px', borderRadius: '12px', background: 'var(--bg-input)', color: 'var(--text-primary)' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '14px' }}>
                <div>
                  <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                    Site web officiel
                  </label>
                  <input
                    type="url"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    className="form-input"
                    style={{ width: '100%', padding: '12px 14px', borderRadius: '12px', background: 'var(--bg-input)', color: 'var(--text-primary)' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                    Taille de l'entreprise
                  </label>
                  <select
                    value={companySize}
                    onChange={(e: any) => setCompanySize(e.target.value)}
                    className="form-input"
                    style={{ width: '100%', padding: '12px 14px', borderRadius: '12px', background: 'var(--bg-input)', color: 'var(--text-primary)' }}
                  >
                    <option value="startup">Startup (1-10)</option>
                    <option value="small">PME (11-50)</option>
                    <option value="medium">Moyenne entreprise (51-250)</option>
                    <option value="large">Grande entreprise (251-1000)</option>
                    <option value="enterprise">Groupe (+1000)</option>
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                    Ville / Siège
                  </label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="form-input"
                    style={{ width: '100%', padding: '12px 14px', borderRadius: '12px', background: 'var(--bg-input)', color: 'var(--text-primary)' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                  Description & Culture d'entreprise
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="form-input"
                  style={{ width: '100%', padding: '12px 14px', borderRadius: '12px', background: 'var(--bg-input)', color: 'var(--text-primary)' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '16px' }}>
                <button onClick={() => setStep(1)} className="btn btn-secondary" style={{ padding: '12px 24px' }}>
                  ← Précédent
                </button>
                <button onClick={handleCreateCompany} disabled={loading} className="btn btn-primary" style={{ padding: '12px 32px', fontWeight: 700 }}>
                  {loading ? 'Enregistrement...' : 'Valider & Créer une première offre →'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================== */}
        {/* STEP 3: PREMIÈRE OFFRE D'EMPLOI */}
        {/* ================================================================== */}
        {step === 3 && (
          <div>
            <h2 style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '8px' }}>
              Publier votre première offre
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', marginBottom: '24px' }}>
              Décrivez le poste pour que l'IA vectorise le besoin et trouve les profils en affinité directe.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              <div>
                <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                  Intitulé du poste <span style={{ color: '#EF4444' }}>*</span>
                </label>
                <input
                  type="text"
                  required
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  className="form-input"
                  style={{ width: '100%', padding: '12px 14px', borderRadius: '12px', background: 'var(--bg-input)', color: 'var(--text-primary)' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                    Type de contrat
                  </label>
                  <select
                    value={contractType}
                    onChange={(e) => setContractType(e.target.value)}
                    className="form-input"
                    style={{ width: '100%', padding: '12px 14px', borderRadius: '12px', background: 'var(--bg-input)', color: 'var(--text-primary)' }}
                  >
                    <option value="cdi">CDI</option>
                    <option value="freelance">Freelance</option>
                    <option value="cdd">CDD</option>
                    <option value="stage">Stage</option>
                    <option value="alternance">Alternance</option>
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                    Mode de travail
                  </label>
                  <select
                    value={workMode}
                    onChange={(e) => setWorkMode(e.target.value)}
                    className="form-input"
                    style={{ width: '100%', padding: '12px 14px', borderRadius: '12px', background: 'var(--bg-input)', color: 'var(--text-primary)' }}
                  >
                    <option value="remote">Full Remote</option>
                    <option value="hybrid">Hybride</option>
                    <option value="on_site">Sur site</option>
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                    Salaire min (€)
                  </label>
                  <input
                    type="number"
                    value={salaryMin}
                    onChange={(e) => setSalaryMin(e.target.value)}
                    className="form-input"
                    style={{ width: '100%', padding: '12px 14px', borderRadius: '12px', background: 'var(--bg-input)', color: 'var(--text-primary)' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                    Salaire max (€)
                  </label>
                  <input
                    type="number"
                    value={salaryMax}
                    onChange={(e) => setSalaryMax(e.target.value)}
                    className="form-input"
                    style={{ width: '100%', padding: '12px 14px', borderRadius: '12px', background: 'var(--bg-input)', color: 'var(--text-primary)' }}
                  />
                </div>
              </div>

              {/* Skills */}
              <div>
                <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '8px' }}>
                  Compétences techniques requises :
                </label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
                  {requiredSkills.map((sk, idx) => (
                    <span
                      key={idx}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '8px',
                        background: 'rgba(180, 83, 9, 0.16)',
                        color: '#A78BFA',
                        fontSize: '0.85rem',
                        fontWeight: 600,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                    >
                      {sk}
                      <button
                        type="button"
                        onClick={() => setRequiredSkills(requiredSkills.filter((_, i) => i !== idx))}
                        style={{ background: 'none', border: 'none', color: '#EF4444', cursor: 'pointer', padding: 0 }}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="text"
                    value={newSkill}
                    onChange={(e) => setNewSkill(e.target.value)}
                    placeholder="Ajouter une compétence requise..."
                    className="form-input"
                    style={{ flex: 1, padding: '10px 14px', borderRadius: '10px', background: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.85rem' }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && newSkill.trim()) {
                        e.preventDefault()
                        setRequiredSkills([...requiredSkills, newSkill.trim()])
                        setNewSkill('')
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (newSkill.trim()) {
                        setRequiredSkills([...requiredSkills, newSkill.trim()])
                        setNewSkill('')
                      }
                    }}
                    className="btn btn-secondary"
                    style={{ padding: '10px 18px', fontSize: '0.85rem' }}
                  >
                    Ajouter
                  </button>
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                  Description de la mission
                </label>
                <textarea
                  rows={4}
                  value={jobDescription}
                  onChange={(e) => setJobDescription(e.target.value)}
                  className="form-input"
                  style={{ width: '100%', padding: '12px 14px', borderRadius: '12px', background: 'var(--bg-input)', color: 'var(--text-primary)' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '16px' }}>
                <button onClick={() => setStep(2)} className="btn btn-secondary" style={{ padding: '12px 24px' }}>
                  ← Précédent
                </button>
                <button onClick={handleCreateJob} disabled={loading} className="btn btn-primary" style={{ padding: '12px 32px', fontWeight: 700 }}>
                  {loading ? 'Publication...' : 'Publier & Calculer les Correspondances →'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================== */}
        {/* STEP 4: ACTIVATION DU MATCHING */}
        {/* ================================================================== */}
        {step === 4 && (
          <div style={{ textAlign: 'center', padding: '20px 0' }}>
            <div
              style={{
                width: '72px',
                height: '72px',
                borderRadius: '50%',
                background: 'rgba(180, 83, 9, 0.16)',
                border: '1px solid rgba(180, 83, 9, 0.4)',
                color: '#A78BFA',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '2.4rem',
                margin: '0 auto 24px',
              }}
            >
              🚀
            </div>

            <h1 style={{ fontSize: '2rem', fontWeight: 900, color: 'var(--text-primary)', marginBottom: '12px' }}>
              Votre Espace Recruteur est Prêt !
            </h1>

            <p style={{ color: 'var(--text-secondary)', fontSize: '1rem', lineHeight: 1.6, maxWidth: '580px', margin: '0 auto 32px' }}>
              Votre offre <strong>{jobTitle}</strong> est publiée. Le moteur analyse en temps réel les talents qualifiés et vous présente les profils sous forme anonymisée avec scores explicables.
            </p>

            <div style={{ display: 'flex', justifyContent: 'center', gap: '16px' }}>
              <button
                onClick={() => router.push('/recruiter')}
                className="btn btn-primary"
                style={{
                  padding: '16px 40px',
                  fontSize: '1.05rem',
                  fontWeight: 800,
                  background: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)',
                }}
              >
                Accéder au Dashboard Recruteur & Découvrir les Talents →
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

