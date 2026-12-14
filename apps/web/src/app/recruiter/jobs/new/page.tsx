'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

interface AuthUser {
  id: string
  email: string
  firstName?: string | null
  lastName?: string | null
  role: string
  emailVerified?: boolean
}

export default function NewJobPage() {
  const router = useRouter()
  const [authUser, setAuthUser] = useState<AuthUser | null>(null)
  const [authChecking, setAuthChecking] = useState(true)

  // Mandatory legal employer identification (zero anonymous job posting)
  const [legalCompanyName, setLegalCompanyName] = useState('')
  const [legalTaxId, setLegalTaxId] = useState('')
  const [companyWebsite, setCompanyWebsite] = useState('')
  const [legalAttestation, setLegalAttestation] = useState(false)

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [contractType, setContractType] = useState('cdi')
  const [workMode, setWorkMode] = useState('hybrid')
  const [experienceLevel, setExperienceLevel] = useState('mid')
  const [city, setCity] = useState('Casablanca')
  const [salaryMin, setSalaryMin] = useState<number | ''>(15000)
  const [salaryMax, setSalaryMax] = useState<number | ''>(25000)
  const [skillInput, setSkillInput] = useState('')
  const [requiredSkills, setRequiredSkills] = useState<string[]>(['TypeScript', 'Node.js', 'PostgreSQL'])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/v1/auth/me', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.success && json.data?.user) {
          setAuthUser(json.data.user)
        }
      })
      .catch(() => {})
      .finally(() => setAuthChecking(false))
  }, [])

  const addSkill = () => {
    if (skillInput.trim() && !requiredSkills.includes(skillInput.trim())) {
      setRequiredSkills([...requiredSkills, skillInput.trim()])
      setSkillInput('')
    }
  }

  const removeSkill = (skill: string) => {
    setRequiredSkills(requiredSkills.filter((s) => s !== skill))
  }

  const handleSubmit = async (publishNow: boolean) => {
    if (!legalCompanyName.trim() || legalTaxId.trim().length < 5) {
      setError('Identification légale obligatoire : renseignez la raison sociale et votre identifiant légal (ICE, RC ou SIRET).')
      return
    }
    if (!legalAttestation) {
      setError('Vous devez certifier être légalement habilité à publier cette offre au nom de votre entreprise.')
      return
    }
    if (!title || description.length < 50) {
      setError('Veuillez renseigner un titre et une description détaillée (minimum 50 caractères).')
      return
    }

    setLoading(true)
    setError(null)

    try {
      // 1. Créer l'offre
      const res = await fetch('/api/v1/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          title,
          description,
          contractType,
          workMode,
          experienceLevel,
          city,
          country: 'Maroc',
          salaryMin: salaryMin ? Number(salaryMin) : undefined,
          salaryMax: salaryMax ? Number(salaryMax) : undefined,
          requiredSkills: requiredSkills.map((name) => ({ name, isMandatory: true })),
        }),
      })

      const data = await res.json()
      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || 'Erreur lors de la création de l\'offre')
      }

      const jobId = data.data.id

      // 2. Si publication demandée
      if (publishNow) {
        await fetch(`/api/v1/jobs/${jobId}/publish`, { method: 'POST', credentials: 'include' })
      }

      router.push('/recruiter')
    } catch (err: any) {
      setError(err.message || 'Une erreur est survenue')
    } finally {
      setLoading(false)
    }
  }

  const isAuthorizedRecruiter =
    authUser && (authUser.role === 'recruiter' || authUser.role === 'company_admin' || authUser.role === 'platform_admin')

  if (authChecking) {
    return (
      <div className="container" style={{ padding: '72px 20px', maxWidth: '760px', textAlign: 'center', color: 'var(--text-secondary)' }}>
        Vérification de votre identité employeur...
      </div>
    )
  }

  if (!isAuthorizedRecruiter) {
    return (
      <div className="container" style={{ padding: '56px 20px 96px', maxWidth: '820px' }}>
        <div
          style={{
            padding: '42px 38px',
            borderRadius: '26px',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-default)',
            boxShadow: 'var(--shadow-lg)',
          }}
        >
          <div style={{ fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.09em', color: 'var(--accent-warm)', marginBottom: '10px' }}>
            Conformité légale &amp; confiance candidats
          </div>
          <h1 style={{ margin: '0 0 12px', fontSize: 'clamp(1.7rem, 3.2vw, 2.35rem)', fontWeight: 800, lineHeight: 1.12, color: 'var(--text-primary)' }}>
            Aucune offre anonyme n&apos;est autorisée sur SmartMatch Nexus.
          </h1>
          <p style={{ margin: '0 0 26px', fontSize: '0.96rem', lineHeight: 1.68, color: 'var(--text-secondary)' }}>
            Pour protéger les candidats contre les fausses annonces et respecter la réglementation du travail, toute publication d&apos;offre exige une identité employeur vérifiée.
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '14px', marginBottom: '28px' }}>
            {[
              { step: '1. Compte vérifié', desc: 'Connexion obligatoire via un compte recruteur avec adresse email confirmée.' },
              { step: '2. Identifiant légal', desc: 'Raison sociale officielle et numéro légal (ICE / RC au Maroc, SIRET en Europe).' },
              { step: '3. Traçabilité', desc: 'Chaque offre est rattachée publiquement à son entreprise et au responsable de publication.' },
            ].map((item) => (
              <div
                key={item.step}
                style={{
                  padding: '16px 18px',
                  borderRadius: '14px',
                  background: 'var(--bg-tertiary)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div style={{ fontSize: '0.84rem', fontWeight: 800, color: 'var(--accent-warm)', marginBottom: '4px' }}>{item.step}</div>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>{item.desc}</div>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <Link href="/login" className="btn btn-primary" style={{ textDecoration: 'none', padding: '12px 22px', borderRadius: '11px' }}>
              Se connecter (Espace Recruteur)
            </Link>
            <Link href="/recruiter/signup" className="btn btn-secondary" style={{ textDecoration: 'none', padding: '12px 20px', borderRadius: '11px' }}>
              Créer un compte Entreprise vérifié
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="container" style={{ padding: '44px 20px 88px', maxWidth: '820px' }}>
      <div style={{ marginBottom: '26px' }}>
        <Link href="/recruiter" style={{ color: 'var(--text-muted)', fontSize: '0.88rem', textDecoration: 'none' }}>
          &larr; Retour à l&apos;espace recruteur
        </Link>
        <h1 style={{ fontSize: '2.15rem', fontWeight: 800, marginTop: '10px', marginBottom: '6px' }}>
          Publier une nouvelle offre d&apos;emploi
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.96rem', margin: 0 }}>
          Votre annonce sera publiée sous votre identité employeur vérifiée et mise en correspondance automatiquement avec le vivier de talents.
        </p>
      </div>

      {/* Verified Publisher Banner */}
      <div
        style={{
          padding: '16px 20px',
          borderRadius: '16px',
          background: 'rgba(16, 185, 129, 0.08)',
          border: '1px solid rgba(16, 185, 129, 0.28)',
          marginBottom: '24px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          flexWrap: 'wrap',
        }}
      >
        <div>
          <div style={{ fontSize: '0.74rem', fontWeight: 800, color: '#059669', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
            Identité recruteur authentifiée
          </div>
          <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}>
            {[authUser.firstName, authUser.lastName].filter(Boolean).join(' ') || 'Recruteur'} &middot; {authUser.email}
          </div>
        </div>
        <span style={{ padding: '4px 10px', borderRadius: '999px', background: 'var(--bg-secondary)', fontSize: '0.74rem', fontWeight: 700, color: '#059669' }}>
          Publication non anonyme ✓
        </span>
      </div>

      {error && (
        <div
          style={{
            padding: '14px 18px',
            backgroundColor: 'rgba(239, 68, 68, 0.08)',
            color: '#DC2626',
            borderRadius: '12px',
            border: '1px solid rgba(239, 68, 68, 0.25)',
            marginBottom: '22px',
            fontSize: '0.88rem',
          }}
        >
          {error}
        </div>
      )}

      <div className="glass-panel" style={{ padding: '34px', borderRadius: '22px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Legal Employer Identification Block */}
          <div style={{ padding: '18px 20px', borderRadius: '16px', background: 'var(--bg-tertiary)', border: '1px solid var(--border-subtle)', display: 'grid', gap: '14px' }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--accent-warm)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Identification légale de l&apos;entreprise (Obligatoire)
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '6px' }}>
                  Raison sociale officielle *
                </label>
                <input
                  type="text"
                  required
                  className="input-field"
                  value={legalCompanyName}
                  onChange={(e) => setLegalCompanyName(e.target.value)}
                  placeholder="ex: Atlas Technologies SARL"
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '6px' }}>
                  Identifiant légal (ICE / RC / SIRET) *
                </label>
                <input
                  type="text"
                  required
                  className="input-field"
                  value={legalTaxId}
                  onChange={(e) => setLegalTaxId(e.target.value)}
                  placeholder="ex: ICE 002345678000012"
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '6px' }}>
                  Site officiel ou domaine pro
                </label>
                <input
                  type="url"
                  className="input-field"
                  value={companyWebsite}
                  onChange={(e) => setCompanyWebsite(e.target.value)}
                  placeholder="https://entreprise.ma"
                />
              </div>
            </div>

            <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', fontSize: '0.84rem', color: 'var(--text-secondary)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={legalAttestation}
                onChange={(e) => setLegalAttestation(e.target.checked)}
                style={{ marginTop: '3px' }}
              />
              <span>
                Je certifie sur l&apos;honneur être légalement habilité à publier cette offre au nom de l&apos;entreprise indiquée ci-dessus et que le poste est réel.
              </span>
            </label>
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: '600', marginBottom: '6px' }}>
              Intitulé du poste *
            </label>
            <input
              type="text"
              required
              className="input-field"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="ex: Développeur Senior Fullstack Node.js / React"
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: '600', marginBottom: '6px' }}>
                Type de contrat
              </label>
              <select
                className="input-field"
                value={contractType}
                onChange={(e) => setContractType(e.target.value)}
              >
                <option value="cdi">CDI</option>
                <option value="cdd">CDD</option>
                <option value="freelance">Freelance</option>
                <option value="stage">Stage</option>
                <option value="alternance">Alternance</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: '600', marginBottom: '6px' }}>
                Mode de travail
              </label>
              <select
                className="input-field"
                value={workMode}
                onChange={(e) => setWorkMode(e.target.value)}
              >
                <option value="hybrid">Hybride</option>
                <option value="remote">100% Télétravail</option>
                <option value="on_site">Sur site</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: '600', marginBottom: '6px' }}>
                Ville
              </label>
              <input
                type="text"
                className="input-field"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Casablanca"
              />
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: '600', marginBottom: '6px' }}>
              Description détaillée de la mission (minimum 50 caractères) *
            </label>
            <textarea
              className="input-field"
              rows={6}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Décrivez les objectifs du poste, l'environnement technique, les responsabilités au quotidien..."
            />
          </div>

          {/* Skills Tag Input */}
          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: '600', marginBottom: '6px' }}>
              Compétences requises (utilisées pour le matching vectoriel)
            </label>
            <div style={{ display: 'flex', gap: '8px', marginBottom: '10px' }}>
              <input
                type="text"
                className="input-field"
                value={skillInput}
                onChange={(e) => setSkillInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addSkill()
                  }
                }}
                placeholder="Ajouter une compétence (ex: Docker, GraphQL) et appuyer sur Entrée"
              />
              <button type="button" onClick={addSkill} className="btn btn-secondary">
                Ajouter
              </button>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {requiredSkills.map((sk) => (
                <span
                  key={sk}
                  className="badge badge-score"
                  style={{ cursor: 'pointer', padding: '6px 12px' }}
                  onClick={() => removeSkill(sk)}
                  title="Cliquer pour supprimer"
                >
                  {sk} ✕
                </span>
              ))}
            </div>
          </div>

          {/* Salary expectations */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: '600', marginBottom: '6px' }}>
                Salaire Minimum (MAD/mois)
              </label>
              <input
                type="number"
                className="input-field"
                value={salaryMin}
                onChange={(e) => setSalaryMin(e.target.value === '' ? '' : Number(e.target.value))}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: '600', marginBottom: '6px' }}>
                Salaire Maximum (MAD/mois)
              </label>
              <input
                type="number"
                className="input-field"
                value={salaryMax}
                onChange={(e) => setSalaryMax(e.target.value === '' ? '' : Number(e.target.value))}
              />
            </div>
          </div>

          {/* Action buttons */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '16px' }}>
            <button
              type="button"
              disabled={loading}
              onClick={() => handleSubmit(false)}
              className="btn btn-secondary"
            >
              Enregistrer en brouillon
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => handleSubmit(true)}
              className="btn btn-primary"
            >
              {loading ? 'Publication...' : '🚀 Publier & Calculer les Matches'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
