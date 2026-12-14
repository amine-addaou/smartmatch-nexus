'use client'

// ==============================================================================
// SmartMatch Nexus — Public Company Showcase Page (/companies/[slug])
// Company bio, sector, verified status, active jobs, and professional contact modal
// ==============================================================================

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'

interface CompanyData {
  id: string
  name: string
  slug: string
  description?: string
  website?: string
  logoUrl?: string
  size?: string
  sector?: string
  city?: string
  country?: string
  linkedinUrl?: string
  status: string
  jobs: Array<{
    id: string
    title: string
    description: string
    contractType: string
    workMode: string
    city?: string
    salaryMin?: number
    salaryMax?: number
    salaryCurrency?: string
    requiredSkills?: any[]
  }>
}

export default function CompanyPublicPage() {
  const params = useParams()
  const slug = (params?.['slug'] as string) || ''
  const [company, setCompany] = useState<CompanyData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Contact Modal State
  const [contactOpen, setContactOpen] = useState(false)
  const [senderName, setSenderName] = useState('')
  const [senderEmail, setSenderEmail] = useState('')
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [sentSuccess, setSentSuccess] = useState(false)

  useEffect(() => {
    if (!slug) return
    setLoading(true)
    fetch(`/api/v1/public/companies/${slug}`)
      .then((res) => res.json())
      .then((json) => {
        if (json.success && json.data) {
          setCompany(json.data)
        } else {
          setError(json.error?.message || 'Entreprise introuvable')
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [slug])

  const handleSendContact = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!company) return
    setSending(true)

    try {
      const res = await fetch('/api/v1/public/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetType: 'company',
          targetId: company.id,
          senderName,
          senderEmail,
          subject,
          message,
        }),
      })

      if (res.ok) {
        setSentSuccess(true)
        setTimeout(() => {
          setContactOpen(false)
          setSentSuccess(false)
          setSubject('')
          setMessage('')
        }, 2200)
      }
    } catch {
      // ignore
    } finally {
      setSending(false)
    }
  }

  if (loading) {
    return (
      <div style={{ maxWidth: '1080px', margin: '60px auto', padding: '0 20px', textAlign: 'center' }}>
        <p style={{ color: 'var(--text-secondary)' }}>Chargement de l'entreprise...</p>
      </div>
    )
  }

  if (error || !company) {
    return (
      <div style={{ maxWidth: '800px', margin: '60px auto', padding: '40px 20px', textAlign: 'center' }}>
        <h2 style={{ color: 'var(--text-primary)', marginBottom: '12px' }}>Entreprise introuvable</h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '20px' }}>
          La fiche entreprise demandée n'existe pas ou n'a pas encore été validée.
        </p>
        <Link
          href="/jobs"
          style={{
            padding: '10px 20px',
            borderRadius: '10px',
            background: 'var(--bg-tertiary)',
            color: 'var(--cyan)',
            border: '1px solid var(--border-default)',
            textDecoration: 'none',
            fontWeight: 700,
          }}
        >
          ← Retour aux offres d'emploi
        </Link>
      </div>
    )
  }

  return (
    <div style={{ maxWidth: '1140px', margin: '0 auto', padding: '40px 20px 80px' }}>
      {/* Company Header Card */}
      <div
        style={{
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-default)',
          borderRadius: '24px',
          padding: '36px',
          boxShadow: 'var(--shadow-md)',
          marginBottom: '32px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '24px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: '20px', alignItems: 'center' }}>
            {/* Logo Avatar */}
            <div
              style={{
                width: '74px',
                height: '74px',
                borderRadius: '18px',
                background: 'linear-gradient(135deg, rgba(180, 83, 9, 0.2) 0%, rgba(180, 83, 9, 0.2) 100%)',
                border: '1px solid rgba(180, 83, 9, 0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '2rem',
                color: 'var(--cyan)',
                fontWeight: 900,
              }}
            >
              {company.logoUrl ? (
                <img src={company.logoUrl} alt={company.name} style={{ width: '100%', height: '100%', borderRadius: '18px', objectFit: 'cover' }} />
              ) : (
                company.name[0]?.toUpperCase()
              )}
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                <h1 style={{ fontSize: '1.8rem', fontWeight: 900, color: 'var(--text-primary)', margin: 0 }}>
                  {company.name}
                </h1>
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 800,
                    padding: '3px 8px',
                    borderRadius: '6px',
                    background: 'rgba(180, 83, 9, 0.12)',
                    color: 'var(--cyan)',
                    border: '1px solid rgba(180, 83, 9, 0.25)',
                    textTransform: 'uppercase',
                  }}
                >
                  ✓ Vérifié Nexus
                </span>
              </div>

              <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', margin: 0 }}>
                🏢 {company.sector || 'Technologie & Cybersécurité'} • 📍 {company.city || 'Paris'}, {company.country || 'France'}
                {company.size && ` • 👥 ${company.size}`}
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            {company.website && (
              <a
                href={company.website}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  padding: '10px 18px',
                  borderRadius: '12px',
                  border: '1px solid var(--border-default)',
                  background: 'var(--bg-tertiary)',
                  color: 'var(--text-primary)',
                  fontSize: '0.86rem',
                  fontWeight: 700,
                  textDecoration: 'none',
                }}
              >
                Site web ↗
              </a>
            )}

            <button
              onClick={() => setContactOpen(true)}
              style={{
                padding: '10px 22px',
                borderRadius: '12px',
                border: 'none',
                background: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)',
                color: '#030712',
                fontSize: '0.86rem',
                fontWeight: 900,
                cursor: 'pointer',
                boxShadow: '0 4px 14px rgba(180, 83, 9, 0.25)',
              }}
            >
              ✉ Contacter l'entreprise
            </button>
          </div>
        </div>

        {/* Company Bio */}
        {company.description && (
          <div style={{ marginTop: '24px', paddingTop: '20px', borderTop: '1px solid var(--border-subtle)' }}>
            <h4 style={{ fontSize: '0.94rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '8px' }}>
              À propos de l'entreprise
            </h4>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', lineHeight: 1.6, margin: 0 }}>
              {company.description}
            </p>
          </div>
        )}
      </div>

      {/* Published Openings Section */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <h2 style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
            Offres d'emploi ouvertes ({company.jobs?.length || 0})
          </h2>
          <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            Matching vectoriel actif
          </span>
        </div>

        {company.jobs && company.jobs.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {company.jobs.map((job) => (
              <div
                key={job.id}
                style={{
                  padding: '20px 24px',
                  borderRadius: '16px',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-default)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '16px',
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '4px' }}>
                    {job.title}
                  </h3>
                  <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', margin: 0 }}>
                    {job.contractType?.toUpperCase()} • {job.workMode === 'remote' ? 'Télétravail' : job.city || 'France'}
                  </p>
                </div>

                <Link
                  href={`/jobs?search=${encodeURIComponent(job.title)}`}
                  style={{
                    padding: '8px 18px',
                    borderRadius: '10px',
                    background: 'rgba(180, 83, 9, 0.1)',
                    border: '1px solid rgba(180, 83, 9, 0.25)',
                    color: 'var(--cyan)',
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    textDecoration: 'none',
                  }}
                >
                  Postuler →
                </Link>
              </div>
            ))}
          </div>
        ) : (
          <div
            style={{
              padding: '40px 20px',
              textAlign: 'center',
              borderRadius: '18px',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-default)',
              color: 'var(--text-secondary)',
            }}
          >
            <p>Aucune offre publique active actuellement pour cette entreprise.</p>
          </div>
        )}
      </div>

      {/* Contact Modal */}
      {contactOpen && (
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
            if (e.target === e.currentTarget) setContactOpen(false)
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '540px',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-default)',
              borderRadius: '20px',
              padding: '28px',
              boxShadow: 'var(--shadow-xl)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                Contacter {company.name}
              </h3>
              <button
                onClick={() => setContactOpen(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', fontSize: '1.2rem', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            {sentSuccess ? (
              <div style={{ textAlign: 'center', padding: '30px 0' }}>
                <span style={{ fontSize: '2.5rem', display: 'block', marginBottom: '10px' }}>✓</span>
                <p style={{ color: '#10B981', fontWeight: 700, fontSize: '1.05rem' }}>
                  Votre message a été transmis avec succès !
                </p>
              </div>
            ) : (
              <form onSubmit={handleSendContact} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                    Votre nom complet *
                  </label>
                  <input
                    type="text"
                    required
                    value={senderName}
                    onChange={(e) => setSenderName(e.target.value)}
                    placeholder="Ex: Jean Dupont"
                    style={{
                      width: '100%',
                      padding: '10px 14px',
                      borderRadius: '10px',
                      border: '1px solid var(--border-default)',
                      background: 'var(--bg-input)',
                      color: 'var(--text-primary)',
                      fontSize: '0.88rem',
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                    Votre adresse email professionnelle *
                  </label>
                  <input
                    type="email"
                    required
                    value={senderEmail}
                    onChange={(e) => setSenderEmail(e.target.value)}
                    placeholder="Ex: jean.dupont@email.com"
                    style={{
                      width: '100%',
                      padding: '10px 14px',
                      borderRadius: '10px',
                      border: '1px solid var(--border-default)',
                      background: 'var(--bg-input)',
                      color: 'var(--text-primary)',
                      fontSize: '0.88rem',
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                    Objet du message *
                  </label>
                  <input
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Ex: Candidature spontanée / Opportunité de collaboration"
                    style={{
                      width: '100%',
                      padding: '10px 14px',
                      borderRadius: '10px',
                      border: '1px solid var(--border-default)',
                      background: 'var(--bg-input)',
                      color: 'var(--text-primary)',
                      fontSize: '0.88rem',
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                    Message *
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Présentez votre profil ou votre demande..."
                    style={{
                      width: '100%',
                      padding: '10px 14px',
                      borderRadius: '10px',
                      border: '1px solid var(--border-default)',
                      background: 'var(--bg-input)',
                      color: 'var(--text-primary)',
                      fontSize: '0.88rem',
                      resize: 'vertical',
                    }}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                  <button
                    type="button"
                    onClick={() => setContactOpen(false)}
                    style={{
                      padding: '10px 18px',
                      borderRadius: '10px',
                      border: '1px solid var(--border-default)',
                      background: 'transparent',
                      color: 'var(--text-secondary)',
                      fontSize: '0.86rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={sending}
                    style={{
                      padding: '10px 22px',
                      borderRadius: '10px',
                      border: 'none',
                      background: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)',
                      color: '#030712',
                      fontSize: '0.86rem',
                      fontWeight: 800,
                      cursor: sending ? 'wait' : 'pointer',
                    }}
                  >
                    {sending ? 'Envoi...' : 'Envoyer le message'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
