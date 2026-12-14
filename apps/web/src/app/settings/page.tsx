'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { NexusAIChat } from '@/components/NexusAIChat'

type TabKey = 'personal' | 'accounts' | 'security' | 'danger'

export default function AccountSettingsPage() {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<TabKey>('personal')
  const [loading, setLoading] = useState(true)
  const [user, setUser] = useState<any>(null)

  // Personal fields
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [phone, setPhone] = useState('')
  const [city, setCity] = useState('')
  const [country, setCountry] = useState('')
  const [headline, setHeadline] = useState('')
  const [summary, setSummary] = useState('')
  const [avatarUrl, setAvatarUrl] = useState('')

  // Linked accounts & URLs
  const [linkedinUrl, setLinkedinUrl] = useState('')
  const [githubUrl, setGithubUrl] = useState('')
  const [portfolioUrl, setPortfolioUrl] = useState('')

  // Security & Privacy
  const [ghostMode, setGhostMode] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  // Danger zone
  const [deleteEmail, setDeleteEmail] = useState('')

  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const avatarInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    async function load() {
      try {
        const meRes = await fetch('/api/v1/auth/me', { credentials: 'include' })
        if (!meRes.ok) {
          router.push('/login')
          return
        }
        const meJson = await meRes.json()
        const u = meJson.data?.user || meJson.user
        if (!u) {
          router.push('/login')
          return
        }
        setUser(u)
        setFirstName(u.firstName || '')
        setLastName(u.lastName || '')
        setAvatarUrl(u.avatarUrl || '')

        if (u.role === 'candidate') {
          const pRes = await fetch('/api/v1/candidates/me/profile', { credentials: 'include' }).catch(() => null)
          if (pRes?.ok) {
            const pj = await pRes.json()
            const p = pj.data?.profile
            if (p) {
              setPhone(p.phoneNumber || '')
              setCity(p.currentCity || '')
              setCountry(p.currentCountry || '')
              setHeadline(p.headline || '')
              setSummary(p.summary || '')
              setLinkedinUrl(p.linkedinUrl || '')
              setGithubUrl(p.githubUrl || '')
              setPortfolioUrl(p.portfolioUrl || '')
              setGhostMode(Boolean(p.ghostModeEnabled))
            }
          }
        }
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [router])

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (!f) return
    if (f.size > 5 * 1024 * 1024) {
      setToast({ type: 'err', text: 'La photo ne doit pas dépasser 5 Mo.' })
      return
    }
    const reader = new FileReader()
    reader.onload = (ev) => setAvatarUrl(String(ev.target?.result || ''))
    reader.readAsDataURL(f)
  }

  const handleSavePersonal = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setToast(null)
    try {
      const res = await fetch('/api/v1/candidates/me/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          avatarUrl: avatarUrl || undefined,
          phoneNumber: phone.trim(),
          currentCity: city.trim(),
          currentCountry: country.trim(),
          headline: headline.trim(),
          summary: summary.trim(),
          linkedinUrl: linkedinUrl.trim() || undefined,
          githubUrl: githubUrl.trim() || undefined,
          portfolioUrl: portfolioUrl.trim() || undefined,
          ghostModeEnabled: ghostMode,
        }),
      })
      if (!res.ok) throw new Error('Impossible d’enregistrer vos modifications.')
      setToast({ type: 'ok', text: 'Vos informations ont été mises à jour avec succès.' })
    } catch (err: any) {
      setToast({ type: 'err', text: err.message || 'Erreur lors de la sauvegarde.' })
    } finally {
      setSaving(false)
    }
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setToast(null)
    if (newPassword.length < 8) {
      setToast({ type: 'err', text: 'Le nouveau mot de passe doit contenir au moins 8 caractères.' })
      return
    }
    if (newPassword !== confirmPassword) {
      setToast({ type: 'err', text: 'Les deux mots de passe ne correspondent pas.' })
      return
    }
    setSaving(true)
    try {
      const res = await fetch('/api/v1/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ currentPassword, newPassword }),
      })
      const d = await res.json().catch(() => null)
      if (!res.ok || !d?.success) {
        throw new Error(d?.error?.message || 'Mot de passe actuel incorrect.')
      }
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setToast({ type: 'ok', text: 'Mot de passe modifié avec succès.' })
    } catch (err: any) {
      setToast({ type: 'err', text: err.message })
    } finally {
      setSaving(false)
    }
  }

  const handleExportData = async () => {
    setSaving(true)
    try {
      const res = await fetch('/api/v1/consents/export-data', { credentials: 'include' })
      if (!res.ok) return
      const payload = await res.json()
      const blob = new Blob([JSON.stringify(payload.data ?? payload, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `smartmatch-nexus-donnees-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
      setToast({ type: 'ok', text: 'Archive de vos données téléchargée.' })
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteAccount = async () => {
    setSaving(true)
    setToast(null)
    try {
      const res = await fetch('/api/v1/consents/request-deletion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ confirmEmail: deleteEmail.trim() }),
      })
      const d = await res.json().catch(() => null)
      if (!res.ok || !d?.success) {
        throw new Error(d?.error?.message || 'Veuillez saisir exactement votre adresse e-mail.')
      }
      await fetch('/api/v1/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {})
      window.location.href = '/'
    } catch (err: any) {
      setToast({ type: 'err', text: err.message })
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div style={{ maxWidth: '1060px', margin: '0 auto', padding: '72px 24px', textAlign: 'center', color: 'var(--text-secondary)' }}>
        Chargement de vos paramètres...
      </div>
    )
  }

  const initials = `${(firstName || 'A')[0] || 'A'}${(lastName || '')[0] || ''}`.toUpperCase()

  return (
    <div style={{ maxWidth: '1080px', margin: '0 auto', padding: '44px 24px 96px' }}>
      <div style={{ marginBottom: '32px' }}>
        <div style={{ fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.09em', color: 'var(--accent-warm)', marginBottom: '8px' }}>
          Gestion du compte
        </div>
        <h1 style={{ margin: '0 0 8px', fontSize: 'clamp(1.85rem, 3.4vw, 2.6rem)', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.03em' }}>
          Paramètres &amp;{' '}
          <span style={{ fontFamily: "'Instrument Serif', Georgia, serif", fontStyle: 'italic', fontWeight: 400, color: 'var(--accent-warm)' }}>
            Préférences.
          </span>
        </h1>
        <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.96rem' }}>
          Modifiez vos informations personnelles, liez vos profils externes, sécurisez votre accès ou gérez vos données.
        </p>
      </div>

      {toast && (
        <div
          style={{
            marginBottom: '22px',
            padding: '14px 18px',
            borderRadius: '14px',
            background: toast.type === 'ok' ? 'rgba(16, 185, 129, 0.1)' : 'rgba(220, 38, 38, 0.08)',
            border: `1px solid ${toast.type === 'ok' ? 'rgba(16, 185, 129, 0.3)' : 'rgba(220, 38, 38, 0.28)'}`,
            color: toast.type === 'ok' ? '#047857' : '#B91C1C',
            fontSize: '0.9rem',
            fontWeight: 700,
          }}
        >
          {toast.text}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(220px, 260px) 1fr', gap: '24px', alignItems: 'start' }}>
        {/* Left Navigation Sidebar */}
        <aside
          style={{
            padding: '12px',
            borderRadius: '22px',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-default)',
            display: 'grid',
            gap: '4px',
          }}
        >
          {[
            { key: 'personal' as TabKey, label: 'Informations personnelles' },
            { key: 'accounts' as TabKey, label: 'Comptes liés & Liens' },
            { key: 'security' as TabKey, label: 'Sécurité & Mode Discret' },
            { key: 'danger' as TabKey, label: 'Données & Suppression' },
          ].map((item) => {
            const active = activeTab === item.key
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                style={{
                  textAlign: 'left',
                  padding: '11px 14px',
                  borderRadius: '12px',
                  border: 'none',
                  background: active ? 'var(--text-primary)' : 'transparent',
                  color: active ? 'var(--bg-primary)' : item.key === 'danger' ? '#DC2626' : 'var(--text-primary)',
                  fontWeight: 700,
                  fontSize: '0.88rem',
                  cursor: 'pointer',
                }}
              >
                {item.label}
              </button>
            )
          })}

          <div style={{ height: '1px', background: 'var(--border-subtle)', margin: '8px 4px' }} />
          <Link href="/security" style={{ padding: '10px 14px', borderRadius: '12px', color: 'var(--text-secondary)', fontSize: '0.84rem', fontWeight: 600, textDecoration: 'none' }}>
            Centre de Confidentialité →
          </Link>
        </aside>

        {/* Right Content Card */}
        <section
          style={{
            padding: '32px',
            borderRadius: '24px',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-default)',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          {activeTab === 'personal' && (
            <form onSubmit={handleSavePersonal} style={{ display: 'grid', gap: '18px' }}>
              <h2 style={secTitleStyle}>Informations personnelles</h2>

              <div style={{ display: 'flex', alignItems: 'center', gap: '18px', padding: '16px', borderRadius: '16px', background: 'var(--bg-tertiary)', flexWrap: 'wrap' }}>
                <div style={{ width: '68px', height: '68px', borderRadius: '50%', background: 'var(--text-primary)', color: 'var(--bg-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '1.35rem', overflow: 'hidden' }}>
                  {avatarUrl ? <img src={avatarUrl} alt="Avatar" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : initials}
                </div>
                <div>
                  <input ref={avatarInputRef} type="file" accept="image/jpeg,image/png,image/webp" style={{ display: 'none' }} onChange={handleAvatarUpload} />
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button type="button" onClick={() => avatarInputRef.current?.click()} style={secBtnStyle}>
                      Changer la photo
                    </button>
                    {avatarUrl && (
                      <button type="button" onClick={() => setAvatarUrl('')} style={{ ...secBtnStyle, color: '#DC2626' }}>
                        Supprimer
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '14px' }}>
                <label style={labelStyle}>
                  <span>Prénom</span>
                  <input value={firstName} onChange={(e) => setFirstName(e.target.value)} style={inputStyle} />
                </label>
                <label style={labelStyle}>
                  <span>Nom</span>
                  <input value={lastName} onChange={(e) => setLastName(e.target.value)} style={inputStyle} />
                </label>
                <label style={labelStyle}>
                  <span>E-mail</span>
                  <input value={user?.email || ''} disabled style={{ ...inputStyle, opacity: 0.7 }} />
                </label>
                <label style={labelStyle}>
                  <span>Téléphone</span>
                  <input value={phone} onChange={(e) => setPhone(e.target.value)} style={inputStyle} />
                </label>
                <label style={labelStyle}>
                  <span>Ville</span>
                  <input value={city} onChange={(e) => setCity(e.target.value)} style={inputStyle} />
                </label>
                <label style={labelStyle}>
                  <span>Pays</span>
                  <input value={country} onChange={(e) => setCountry(e.target.value)} style={inputStyle} />
                </label>
              </div>

              <label style={labelStyle}>
                <span>Titre professionnel</span>
                <input value={headline} onChange={(e) => setHeadline(e.target.value)} style={inputStyle} />
              </label>

              <label style={labelStyle}>
                <span>Présentation</span>
                <textarea rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} style={{ ...inputStyle, resize: 'vertical' }} />
              </label>

              <div>
                <button type="submit" disabled={saving} style={priBtnStyle}>
                  {saving ? 'Enregistrement...' : 'Enregistrer les modifications'}
                </button>
              </div>
            </form>
          )}

          {activeTab === 'accounts' && (
            <form onSubmit={handleSavePersonal} style={{ display: 'grid', gap: '18px' }}>
              <h2 style={secTitleStyle}>Comptes liés &amp; Présence professionnelle</h2>
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                Reliez vos profils externes pour enrichir votre vitrine professionnelle et faciliter les échanges.
              </p>

              <label style={labelStyle}>
                <span>Profil LinkedIn</span>
                <input value={linkedinUrl} onChange={(e) => setLinkedinUrl(e.target.value)} placeholder="https://linkedin.com/in/votre-profil" style={inputStyle} />
              </label>
              <label style={labelStyle}>
                <span>Compte GitHub</span>
                <input value={githubUrl} onChange={(e) => setGithubUrl(e.target.value)} placeholder="https://github.com/votre-pseudo" style={inputStyle} />
              </label>
              <label style={labelStyle}>
                <span>Portfolio / Site personnel</span>
                <input value={portfolioUrl} onChange={(e) => setPortfolioUrl(e.target.value)} placeholder="https://votre-site.com" style={inputStyle} />
              </label>

              <div>
                <button type="submit" disabled={saving} style={priBtnStyle}>
                  {saving ? 'Enregistrement...' : 'Sauvegarder mes liens'}
                </button>
              </div>
            </form>
          )}

          {activeTab === 'security' && (
            <div style={{ display: 'grid', gap: '26px' }}>
              <div>
                <h2 style={secTitleStyle}>Mode Discret &amp; Confidentialité</h2>
                <div style={{ padding: '18px 20px', borderRadius: '16px', background: 'var(--bg-tertiary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                  <div style={{ maxWidth: '460px' }}>
                    <div style={{ fontWeight: 800, fontSize: '0.96rem', color: 'var(--text-primary)' }}>
                      Mode Discret : {ghostMode ? 'Activé' : 'Désactivé'}
                    </div>
                    <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: '3px' }}>
                      Masque votre identité et vos coordonnées tant que vous n&apos;avez pas accepté un échange.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const next = !ghostMode
                      setGhostMode(next)
                      await fetch('/api/v1/candidates/me/profile', {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include',
                        body: JSON.stringify({ ghostModeEnabled: next }),
                      })
                      setToast({ type: 'ok', text: next ? 'Mode Discret activé.' : 'Mode Discret désactivé.' })
                    }}
                    style={ghostMode ? secBtnStyle : priBtnStyle}
                  >
                    {ghostMode ? 'Désactiver' : 'Activer'}
                  </button>
                </div>
              </div>

              <form onSubmit={handleChangePassword} style={{ display: 'grid', gap: '14px', paddingTop: '18px', borderTop: '1px solid var(--border-subtle)' }}>
                <h3 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 800, color: 'var(--text-primary)' }}>Modifier le mot de passe</h3>
                <label style={labelStyle}>
                  <span>Mot de passe actuel</span>
                  <input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} style={inputStyle} />
                </label>
                <label style={labelStyle}>
                  <span>Nouveau mot de passe</span>
                  <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} style={inputStyle} />
                </label>
                <label style={labelStyle}>
                  <span>Confirmer le nouveau mot de passe</span>
                  <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} style={inputStyle} />
                </label>
                <div>
                  <button type="submit" disabled={saving} style={priBtnStyle}>
                    Mettre à jour le mot de passe
                  </button>
                </div>
              </form>
            </div>
          )}

          {activeTab === 'danger' && (
            <div style={{ display: 'grid', gap: '24px' }}>
              <div>
                <h2 style={secTitleStyle}>Exporter mes données personnelles</h2>
                <p style={{ margin: '0 0 14px', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                  Téléchargez une copie complète de votre profil, de vos candidatures et de vos consentements au format JSON.
                </p>
                <button type="button" onClick={handleExportData} disabled={saving} style={secBtnStyle}>
                  Télécharger mon archive personnelle
                </button>
              </div>

              <div style={{ padding: '22px', borderRadius: '18px', background: 'rgba(220, 38, 38, 0.06)', border: '1px solid rgba(220, 38, 38, 0.25)' }}>
                <h3 style={{ margin: '0 0 6px', fontSize: '1.08rem', fontWeight: 800, color: '#B91C1C' }}>
                  Supprimer définitivement mon compte
                </h3>
                <p style={{ margin: '0 0 14px', fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  Cette action est irréversible et supprime votre profil, vos documents et vos messages conformément au RGPD. Saisissez votre adresse e-mail ({user?.email}) pour confirmer.
                </p>
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <input
                    type="email"
                    value={deleteEmail}
                    onChange={(e) => setDeleteEmail(e.target.value)}
                    placeholder={user?.email || 'Votre adresse e-mail'}
                    style={{ ...inputStyle, flex: 1, minWidth: '220px' }}
                  />
                  <button
                    type="button"
                    onClick={handleDeleteAccount}
                    disabled={saving || !deleteEmail.trim()}
                    style={{ ...priBtnStyle, background: '#DC2626', color: '#fff' }}
                  >
                    Supprimer mon compte
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
      <NexusAIChat mode="candidate_coach" candidateName={firstName} />
    </div>
  )
}

const secTitleStyle: React.CSSProperties = {
  margin: '0 0 6px',
  fontSize: '1.3rem',
  fontWeight: 800,
  color: 'var(--text-primary)',
}

const labelStyle: React.CSSProperties = {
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
}

const priBtnStyle: React.CSSProperties = {
  padding: '11px 22px',
  borderRadius: '11px',
  background: 'var(--text-primary)',
  color: 'var(--bg-primary)',
  border: 'none',
  fontWeight: 700,
  fontSize: '0.88rem',
  cursor: 'pointer',
}

const secBtnStyle: React.CSSProperties = {
  padding: '10px 18px',
  borderRadius: '11px',
  background: 'var(--bg-tertiary)',
  color: 'var(--text-primary)',
  border: '1px solid var(--border-default)',
  fontWeight: 700,
  fontSize: '0.86rem',
  cursor: 'pointer',
}
