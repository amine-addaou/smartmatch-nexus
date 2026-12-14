'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'

interface ConsentItem {
  consentType: string
  granted: boolean
  updatedAt?: string
}

const CONSENT_LABELS: Record<string, { title: string; desc: string }> = {
  profile_visible_to_recruiters: {
    title: 'Visibilité auprès des recruteurs vérifiés',
    desc: 'Autorise la présentation de votre profil — ou de sa version anonymisée en Mode Discret — dans les recherches d’entreprises.',
  },
  ai_processing_cv: {
    title: 'Analyse structurée du CV',
    desc: 'Permet d’extraire vos compétences et expériences afin de calculer votre affinité avec les postes ouverts.',
  },
  ai_processing_external: {
    title: 'Recommandations personnalisées',
    desc: 'Active l’accompagnement de carrière contextualisé sans jamais exposer votre identité lorsque le Mode Discret est actif.',
  },
  email_notifications: {
    title: 'Notifications par e-mail',
    desc: 'Confirmations de candidatures, réponses des entreprises et alertes importantes liées à votre compte.',
  },
  job_alerts: {
    title: 'Alertes d’opportunités en direct',
    desc: 'Réception automatique des nouvelles offres pertinentes au Maroc, en Europe et en télétravail.',
  },
  analytics: {
    title: 'Statistiques de progression',
    desc: 'Suivi agrégé de l’évolution de votre profil et des tendances métiers de votre secteur.',
  },
}

const TRUST_PILLARS = [
  {
    id: 'discreet',
    label: 'Mode Discret',
    kicker: 'Protection d’identité par défaut',
    title: 'Explorez le marché sans exposer votre nom ni votre employeur actuel.',
    description:
      'Le Mode Discret sépare strictement vos compétences de votre état civil. Les entreprises découvrent votre parcours, votre niveau d’expertise et vos critères de recherche — mais votre nom, vos coordonnées et votre poste actuel restent protégés côté serveur tant que vous n’avez pas donné votre accord.',
    guarantees: [
      'Masquage appliqué côté serveur avant tout affichage recruteur',
      'Révélation d’identité uniquement après votre validation explicite',
      'Activation et désactivation instantanées depuis votre espace',
    ],
  },
  {
    id: 'employers',
    label: 'Recruteurs vérifiés',
    kicker: 'Zéro offre anonyme',
    title: 'Chaque entreprise qui publie un poste est identifiée légalement.',
    description:
      'La confiance des talents exige une transparence absolue côté employeur. Aucune publication anonyme n’est tolérée : chaque recruteur doit confirmer son adresse professionnelle et rattacher ses offres à une organisation clairement nommée.',
    guarantees: [
      'Identification obligatoire de la raison sociale et des références légales',
      'Contrôle de conformité avant mise en ligne d’une opportunité',
      'Signalement et suspension immédiate en cas d’annonce non conforme',
    ],
  },
  {
    id: 'rights',
    label: 'Maîtrise & RGPD',
    kicker: 'Souveraineté sur vos données',
    title: 'Vos informations vous appartiennent, de la création à l’effacement.',
    description:
      'SmartMatch Nexus applique le principe de minimisation : nous ne collectons que ce qui sert concrètement votre trajectoire professionnelle. Vous pouvez consulter, exporter ou supprimer l’ensemble de vos données à tout moment, sans délai caché.',
    guarantees: [
      'Journalisation horodatée de chaque consentement accordé ou révoqué',
      'Export portable de toutes vos données personnelles en un clic',
      'Droit à l’oubli effectif avec purge complète de votre compte',
    ],
  },
] as const

export default function SecurityPrivacyPage() {
  const [user, setUser] = useState<{ id: string; email: string; role: string } | null>(null)
  const [settings, setSettings] = useState<Record<string, any> | null>(null)
  const [ghostMode, setGhostMode] = useState<boolean>(false)
  const [consents, setConsents] = useState<ConsentItem[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [deleteEmail, setDeleteEmail] = useState('')
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [activePillar, setActivePillar] = useState<(typeof TRUST_PILLARS)[number]['id']>('discreet')

  useEffect(() => {
    async function load() {
      try {
        const meRes = await fetch('/api/v1/auth/me', { credentials: 'include' })
        if (!meRes.ok) {
          setLoading(false)
          return
        }
        const meData = await meRes.json()
        const u = meData.data?.user || meData.user
        if (!u) {
          setLoading(false)
          return
        }
        setUser(u)

        const [privRes, consRes, candRes] = await Promise.all([
          fetch('/api/v1/privacy/settings', { credentials: 'include' }).catch(() => null),
          fetch('/api/v1/consents', { credentials: 'include' }).catch(() => null),
          u.role === 'candidate'
            ? fetch('/api/v1/candidates/me/profile', { credentials: 'include' }).catch(() => null)
            : Promise.resolve(null),
        ])

        if (privRes?.ok) {
          const p = await privRes.json()
          setSettings(p.data || null)
        }
        if (consRes?.ok) {
          const c = await consRes.json()
          setConsents(Array.isArray(c.data) ? c.data : [])
        }
        if (candRes?.ok) {
          const cp = await candRes.json()
          setGhostMode(Boolean(cp.data?.profile?.ghostModeEnabled))
        }
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  const updatePrivacyField = async (patch: Record<string, any>, label: string) => {
    setSaving(label)
    setFeedback(null)
    try {
      const res = await fetch('/api/v1/privacy/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(patch),
      })
      const data = await res.json()
      if (res.ok && data.success) {
        setSettings(data.data)
        setFeedback('Paramètre de confidentialité mis à jour et appliqué immédiatement.')
      }
    } finally {
      setSaving(null)
    }
  }

  const toggleGhostMode = async () => {
    setSaving('ghost')
    setFeedback(null)
    try {
      const nextVal = !ghostMode
      const res = await fetch('/api/v1/candidates/me/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ ghostModeEnabled: nextVal }),
      })
      if (res.ok) {
        setGhostMode(nextVal)
        setFeedback(
          nextVal
            ? 'Mode Discret activé : votre identité, votre e-mail et vos coordonnées sont désormais masqués.'
            : 'Mode Discret désactivé : votre profil complet est visible selon vos réglages.'
        )
      }
    } finally {
      setSaving(null)
    }
  }

  const toggleConsent = async (consentType: string, currentGranted: boolean) => {
    setSaving(consentType)
    setFeedback(null)
    try {
      const res = await fetch('/api/v1/consents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ consentType, granted: !currentGranted }),
      })
      if (res.ok) {
        setConsents((prev) => {
          const exists = prev.some((c) => c.consentType === consentType)
          if (exists) {
            return prev.map((c) => (c.consentType === consentType ? { ...c, granted: !currentGranted } : c))
          }
          return [...prev, { consentType, granted: !currentGranted }]
        })
        setFeedback('Préférence de consentement enregistrée.')
      }
    } finally {
      setSaving(null)
    }
  }

  const handleExportData = async () => {
    setSaving('export')
    try {
      const res = await fetch('/api/v1/consents/export-data', { credentials: 'include' })
      if (!res.ok) return
      const payload = await res.json()
      const blob = new Blob([JSON.stringify(payload.data ?? payload, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `smartmatch-nexus-export-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
      setFeedback('Archive de vos données téléchargée avec succès.')
    } finally {
      setSaving(null)
    }
  }

  const handleRequestDeletion = async () => {
    setSaving('delete')
    try {
      const res = await fetch('/api/v1/consents/request-deletion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ confirmEmail: deleteEmail.trim() }),
      })
      const data = await res.json()
      if (res.ok && data.success) {
        setFeedback('Demande de suppression enregistrée. Votre compte sera purgé conformément au RGPD.')
        setShowDeleteConfirm(false)
      } else {
        setFeedback(data.error?.message || 'Adresse e-mail de confirmation incorrecte.')
      }
    } finally {
      setSaving(null)
    }
  }

  const selectedPillar = TRUST_PILLARS.find((p) => p.id === activePillar) || TRUST_PILLARS[0]

  return (
    <div style={{ maxWidth: '1160px', margin: '0 auto', padding: '56px 24px 104px' }}>
      {/* Split Editorial Hero */}
      <section
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))',
          gap: '40px',
          alignItems: 'center',
          marginBottom: '60px',
        }}
      >
        <div>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '6px 14px',
              borderRadius: '999px',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-default)',
              fontSize: '0.73rem',
              fontWeight: 700,
              letterSpacing: '0.09em',
              textTransform: 'uppercase',
              color: 'var(--accent-warm)',
              marginBottom: '20px',
            }}
          >
            Centre de Confiance &amp; Confidentialité
          </div>

          <h1
            style={{
              margin: '0 0 18px',
              fontSize: 'clamp(2.2rem, 4.2vw, 3.45rem)',
              fontWeight: 800,
              lineHeight: 1.05,
              letterSpacing: '-0.035em',
              color: 'var(--text-primary)',
            }}
          >
            Votre trajectoire,{' '}
            <span
              style={{
                fontFamily: "'Instrument Serif', Georgia, serif",
                fontStyle: 'italic',
                fontWeight: 400,
                color: 'var(--accent-warm)',
              }}
            >
              sous votre contrôle absolu.
            </span>
          </h1>

          <p
            style={{
              margin: '0 0 28px',
              fontSize: '1.02rem',
              lineHeight: 1.72,
              color: 'var(--text-secondary)',
              maxWidth: '540px',
            }}
          >
            Nous concevons chaque échange entre talents et entreprises autour de trois exigences : la discrétion
            complète, la vérification légale des employeurs et le respect intégral de vos choix de confidentialité.
          </p>

          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <Link
              href="/privacy"
              style={{
                padding: '12px 20px',
                borderRadius: '11px',
                background: 'var(--text-primary)',
                color: 'var(--bg-primary)',
                fontWeight: 700,
                fontSize: '0.88rem',
                textDecoration: 'none',
              }}
            >
              Lire la politique de confidentialité
            </Link>
            <Link
              href="/terms"
              style={{
                padding: '12px 20px',
                borderRadius: '11px',
                border: '1px solid var(--border-default)',
                background: 'var(--bg-secondary)',
                color: 'var(--text-primary)',
                fontWeight: 700,
                fontSize: '0.88rem',
                textDecoration: 'none',
              }}
            >
              Conditions d&apos;utilisation
            </Link>
          </div>
        </div>

        {/* Clean Architectural Photo Frame */}
        <div
          style={{
            position: 'relative',
            borderRadius: '28px',
            overflow: 'hidden',
            minHeight: '340px',
            border: '1px solid var(--border-default)',
            boxShadow: 'var(--shadow-lg)',
            background: '#18181b',
          }}
        >
          <img
            src="/images/home/culture-studio.jpg"
            alt="Espace professionnel calme et confidentiel"
            style={{
              width: '100%',
              height: '100%',
              minHeight: '340px',
              objectFit: 'cover',
              display: 'block',
              filter: 'brightness(0.76) saturate(0.92)',
            }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'linear-gradient(180deg, rgba(18,18,20,0.08) 0%, rgba(18,18,20,0.78) 100%)',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'flex-end',
              padding: '28px',
              color: '#FAF8F4',
            }}
          >
            <div style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#F5C98B', marginBottom: '8px' }}>
              Engagement de confiance
            </div>
            <div style={{ fontSize: '1.28rem', fontWeight: 700, lineHeight: 1.32, maxWidth: '380px' }}>
              Aucune donnée revendue. Aucune offre anonyme. Aucune visibilité forcée.
            </div>
          </div>
        </div>
      </section>

      {feedback && (
        <div
          style={{
            marginBottom: '28px',
            padding: '15px 20px',
            borderRadius: '14px',
            background: 'rgba(16, 185, 129, 0.1)',
            border: '1px solid rgba(16, 185, 129, 0.3)',
            color: '#047857',
            fontSize: '0.92rem',
            fontWeight: 600,
          }}
        >
          {feedback}
        </div>
      )}

      {/* Interactive Trust Architecture — Clean Editorial Tabs */}
      <section
        style={{
          padding: '36px',
          borderRadius: '28px',
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-default)',
          boxShadow: 'var(--shadow-md)',
          marginBottom: '48px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            gap: '20px',
            flexWrap: 'wrap',
            marginBottom: '28px',
            paddingBottom: '22px',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <div>
            <div style={{ fontSize: '0.73rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.09em', color: 'var(--accent-warm)', marginBottom: '6px' }}>
              Architecture de protection
            </div>
            <h2 style={{ margin: 0, fontSize: '1.65rem', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
              Comment nous protégeons chaque interaction
            </h2>
          </div>

          <div
            style={{
              display: 'inline-flex',
              padding: '4px',
              borderRadius: '12px',
              background: 'var(--bg-tertiary)',
              border: '1px solid var(--border-default)',
              gap: '4px',
              flexWrap: 'wrap',
            }}
          >
            {TRUST_PILLARS.map((pillar) => {
              const active = pillar.id === activePillar
              return (
                <button
                  key={pillar.id}
                  type="button"
                  onClick={() => setActivePillar(pillar.id)}
                  style={{
                    padding: '9px 16px',
                    borderRadius: '9px',
                    border: 'none',
                    background: active ? 'var(--text-primary)' : 'transparent',
                    color: active ? 'var(--bg-primary)' : 'var(--text-secondary)',
                    fontWeight: 700,
                    fontSize: '0.84rem',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  {pillar.label}
                </button>
              )
            })}
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            gap: '32px',
            alignItems: 'start',
          }}
        >
          <div>
            <div style={{ fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--accent-warm)', marginBottom: '8px' }}>
              {selectedPillar.kicker}
            </div>
            <h3 style={{ margin: '0 0 12px', fontSize: '1.42rem', fontWeight: 800, lineHeight: 1.24, color: 'var(--text-primary)' }}>
              {selectedPillar.title}
            </h3>
            <p style={{ margin: 0, fontSize: '0.96rem', lineHeight: 1.72, color: 'var(--text-secondary)' }}>
              {selectedPillar.description}
            </p>
          </div>

          <div style={{ display: 'grid', gap: '12px' }}>
            {selectedPillar.guarantees.map((item, idx) => (
              <div
                key={item}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '14px',
                  padding: '16px 18px',
                  borderRadius: '16px',
                  background: 'var(--bg-tertiary)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <span
                  style={{
                    width: '26px',
                    height: '26px',
                    borderRadius: '8px',
                    background: 'var(--accent-soft)',
                    color: 'var(--accent-warm)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.76rem',
                    fontWeight: 800,
                    flexShrink: 0,
                  }}
                >
                  0{idx + 1}
                </span>
                <span style={{ fontSize: '0.92rem', lineHeight: 1.55, fontWeight: 600, color: 'var(--text-primary)' }}>
                  {item}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Personal Privacy Control Center */}
      {loading ? (
        <div
          style={{
            padding: '28px 32px',
            borderRadius: '22px',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-default)',
            color: 'var(--text-secondary)',
            fontSize: '0.94rem',
          }}
        >
          Chargement de vos préférences personnelles...
        </div>
      ) : !user ? (
        <section
          style={{
            padding: '36px 40px',
            borderRadius: '26px',
            background: 'var(--text-primary)',
            color: 'var(--bg-primary)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '24px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ maxWidth: '600px' }}>
            <div style={{ fontSize: '0.74rem', fontWeight: 700, letterSpacing: '0.09em', textTransform: 'uppercase', color: '#F5C98B', marginBottom: '8px' }}>
              Espace personnel sécurisé
            </div>
            <h2 style={{ margin: '0 0 8px', fontSize: '1.5rem', fontWeight: 800, lineHeight: 1.2 }}>
              Pilotez votre confidentialité en un clic
            </h2>
            <p style={{ margin: 0, opacity: 0.82, fontSize: '0.95rem', lineHeight: 1.65 }}>
              Connectez-vous pour activer le Mode Discret, régler la visibilité de votre profil, ajuster vos
              consentements ou exporter l&apos;ensemble de vos données.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <Link
              href="/login"
              style={{
                padding: '12px 22px',
                borderRadius: '11px',
                background: 'var(--bg-primary)',
                color: 'var(--text-primary)',
                fontWeight: 700,
                fontSize: '0.9rem',
                textDecoration: 'none',
              }}
            >
              Se connecter
            </Link>
            <Link
              href="/register"
              style={{
                padding: '12px 22px',
                borderRadius: '11px',
                border: '1px solid rgba(255,255,255,0.28)',
                color: 'var(--bg-primary)',
                fontWeight: 700,
                fontSize: '0.9rem',
                textDecoration: 'none',
              }}
            >
              Créer un compte
            </Link>
          </div>
        </section>
      ) : (
        <div style={{ display: 'grid', gap: '24px' }}>
          {user.role === 'candidate' && (
            <div style={panelStyle}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '18px', flexWrap: 'wrap' }}>
                <div>
                  <span
                    style={{
                      display: 'inline-block',
                      padding: '4px 11px',
                      borderRadius: '999px',
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      background: ghostMode ? 'rgba(16, 185, 129, 0.12)' : 'var(--bg-tertiary)',
                      color: ghostMode ? '#047857' : 'var(--text-secondary)',
                      marginBottom: '10px',
                    }}
                  >
                    {ghostMode ? 'Mode Discret actif' : 'Mode Discret désactivé'}
                  </span>
                  <h2 style={{ margin: '0 0 6px', fontSize: '1.28rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    Protection d&apos;identité candidat
                  </h2>
                  <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.92rem', maxWidth: '640px', lineHeight: 1.6 }}>
                    Votre parcours et vos compétences restent valorisés auprès des recruteurs, tandis que votre nom et
                    vos coordonnées demeurent masqués jusqu&apos;à votre accord.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={toggleGhostMode}
                  disabled={saving === 'ghost'}
                  className={ghostMode ? 'btn btn-secondary' : 'btn btn-primary'}
                >
                  {saving === 'ghost' ? 'Enregistrement...' : ghostMode ? 'Désactiver le Mode Discret' : 'Activer le Mode Discret'}
                </button>
              </div>
            </div>
          )}

          {settings && (
            <div style={panelStyle}>
              <h2 style={{ margin: '0 0 18px', fontSize: '1.22rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                Visibilité granulaire du profil et des échanges
              </h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '16px' }}>
                {[
                  { key: 'cvVisibility', label: 'Visibilité du CV' },
                  { key: 'experiencesVisibility', label: 'Expériences professionnelles' },
                  { key: 'connectionsVisibility', label: 'Liste des connexions' },
                  { key: 'activityVisibility', label: 'Activité & publications' },
                ].map((item) => (
                  <label key={item.key} style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                    <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)' }}>{item.label}</span>
                    <select
                      value={settings[item.key] || 'members_only'}
                      disabled={saving === item.key}
                      onChange={(e) => updatePrivacyField({ [item.key]: e.target.value }, item.key)}
                      style={selectStyle}
                    >
                      <option value="public">Public</option>
                      <option value="members_only">Membres vérifiés</option>
                      <option value="connections_only">Mes connexions uniquement</option>
                      <option value="private">Privé (moi uniquement)</option>
                      <option value="ghost_mode">Mode Discret anonymisé</option>
                    </select>
                  </label>
                ))}

                <label style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                  <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                    Qui peut m&apos;envoyer un message ?
                  </span>
                  <select
                    value={settings['whoCanMessage'] || 'everyone'}
                    disabled={saving === 'whoCanMessage'}
                    onChange={(e) => updatePrivacyField({ whoCanMessage: e.target.value }, 'whoCanMessage')}
                    style={selectStyle}
                  >
                    <option value="everyone">Tous les membres</option>
                    <option value="connections_only">Connexions acceptées uniquement</option>
                  </select>
                </label>
              </div>
            </div>
          )}

          <div style={panelStyle}>
            <h2 style={{ margin: '0 0 18px', fontSize: '1.22rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              Autorisations et consentements RGPD
            </h2>
            <div style={{ display: 'grid', gap: '12px' }}>
              {Object.entries(CONSENT_LABELS).map(([type, info]) => {
                const record = consents.find((c) => c.consentType === type)
                const granted = record ? record.granted : type !== 'partner_sharing'
                return (
                  <div
                    key={type}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '16px',
                      padding: '15px 18px',
                      borderRadius: '14px',
                      background: 'var(--bg-tertiary)',
                      border: '1px solid var(--border-subtle)',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ flex: 1, minWidth: '240px' }}>
                      <div style={{ fontWeight: 700, fontSize: '0.94rem', color: 'var(--text-primary)' }}>{info.title}</div>
                      <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: '3px', lineHeight: 1.5 }}>{info.desc}</div>
                    </div>
                    <button
                      type="button"
                      disabled={saving === type}
                      onClick={() => toggleConsent(type, granted)}
                      className={granted ? 'btn btn-primary' : 'btn btn-secondary'}
                      style={{ padding: '8px 16px', fontSize: '0.82rem' }}
                    >
                      {granted ? 'Autorisé' : 'Désactivé'}
                    </button>
                  </div>
                )
              })}
            </div>
          </div>

          <div style={panelStyle}>
            <h2 style={{ margin: '0 0 8px', fontSize: '1.22rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              Portabilité et droit à l&apos;effacement
            </h2>
            <p style={{ margin: '0 0 18px', color: 'var(--text-secondary)', fontSize: '0.92rem', lineHeight: 1.6 }}>
              Téléchargez l&apos;intégralité de vos données personnelles ou demandez la suppression définitive de votre compte.
            </p>
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={handleExportData}
                disabled={saving === 'export'}
                className="btn btn-secondary"
              >
                {saving === 'export' ? 'Préparation...' : 'Télécharger mes données'}
              </button>
              <button
                type="button"
                onClick={() => setShowDeleteConfirm((v) => !v)}
                className="btn btn-secondary"
                style={{ borderColor: 'rgba(220, 38, 38, 0.35)', color: '#DC2626' }}
              >
                Supprimer mon compte
              </button>
            </div>

            {showDeleteConfirm && (
              <div
                style={{
                  marginTop: '18px',
                  padding: '16px',
                  borderRadius: '14px',
                  background: 'rgba(220, 38, 38, 0.06)',
                  border: '1px solid rgba(220, 38, 38, 0.25)',
                  display: 'flex',
                  gap: '12px',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                }}
              >
                <input
                  type="email"
                  placeholder={`Confirmez votre e-mail (${user.email})`}
                  value={deleteEmail}
                  onChange={(e) => setDeleteEmail(e.target.value)}
                  style={{
                    flex: 1,
                    minWidth: '240px',
                    padding: '11px 14px',
                    borderRadius: '10px',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-default)',
                    color: 'var(--text-primary)',
                  }}
                />
                <button
                  type="button"
                  onClick={handleRequestDeletion}
                  disabled={saving === 'delete' || !deleteEmail.trim()}
                  className="btn btn-primary"
                  style={{ background: '#DC2626', color: '#fff' }}
                >
                  Confirmer la suppression
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

const panelStyle: React.CSSProperties = {
  padding: '28px 32px',
  borderRadius: '24px',
  background: 'var(--bg-secondary)',
  border: '1px solid var(--border-default)',
  boxShadow: 'var(--shadow-sm)',
}

const selectStyle: React.CSSProperties = {
  padding: '11px 13px',
  borderRadius: '10px',
  background: 'var(--bg-tertiary)',
  border: '1px solid var(--border-default)',
  color: 'var(--text-primary)',
  fontSize: '0.88rem',
  fontWeight: 500,
}
