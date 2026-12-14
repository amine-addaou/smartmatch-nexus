'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import './home.css'

const EDITORIAL_UNIVERSES = [
  {
    tag: 'Ingénierie & Produit',
    title: 'Tech, Data & Cloud',
    subtitle: 'Équipes produit, cybersécurité et architecture moderne au Maroc et en Europe.',
    image: '/images/home/track-tech.jpg',
    alt: 'Espace de travail d’ingénierie et design contemporain',
    href: '/jobs?q=Full-Stack',
  },
  {
    tag: 'Flexibilité & Liberté',
    title: 'Hybride & Télétravail',
    subtitle: 'Organisations distribuées recrutant des talents francophones et internationaux.',
    image: '/images/home/track-remote.jpg',
    alt: 'Bureau lumineux ouvert sur la mer et les oliviers',
    href: '/jobs?q=remote',
  },
  {
    tag: 'Annuaire en direct',
    title: 'Entreprises qui recrutent',
    subtitle: 'Explorez les équipes actives, leur culture et leur dossier complet avant d’échanger.',
    image: '/images/home/community-loft.jpg',
    alt: 'Équipe échangeant dans un loft lumineux',
    href: '/companies',
  },
  {
    tag: 'Diagnostic instantané',
    title: 'Sublimez votre CV',
    subtitle: 'Score de lisibilité, compétences clés et pistes d’amélioration en quelques secondes.',
    image: '/images/home/track-career.jpg',
    alt: 'Bureau minimaliste dédié à la préparation de carrière',
    href: '/analyze-cv',
  },
] as const

export default function HomePage() {
  const router = useRouter()
  const [searchQuery, setSearchQuery] = useState('')
  const [cityQuery, setCityQuery] = useState('')

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    const params = new URLSearchParams()
    if (searchQuery.trim()) params.set('q', searchQuery.trim())
    if (cityQuery.trim()) params.set('city', cityQuery.trim())
    const qs = params.toString()
    router.push(qs ? `/jobs?${qs}` : '/jobs')
  }

  return (
    <div className="nx-home">
      {/* =================================================================== */}
      {/* 1. CINEMATIC CENTERED EDITORIAL HERO                                */}
      {/* =================================================================== */}
      <section className="nx-hero" style={{ padding: '86px 0 94px' }}>
        <div className="nx-hero-bg-photo" aria-hidden="true" />
        <div className="nx-hero-bg-veil" aria-hidden="true" />
        <div className="nx-wrap">
          <div className="nx-hero-centered" style={{ marginBottom: 0 }}>
            <div className="nx-kicker">
              <span className="nx-live-dot" />
              <span>Maroc &middot; Europe &middot; Télétravail</span>
            </div>

            <h1 className="nx-h1" style={{ maxWidth: '820px', marginBottom: '20px' }}>
              Trouvez la bonne équipe,{' '}
              <span className="nx-serif">construisez votre avenir.</span>
            </h1>

            <p className="nx-lead" style={{ maxWidth: '610px', marginBottom: '34px' }}>
              Une plateforme sobre et exigeante pour explorer des entreprises vérifiées, révéler la force de votre parcours et avancer en toute confidentialité.
            </p>

            {/* Full-Width Spacious Centered Search Bar */}
            <form
              onSubmit={handleSearch}
              className="nx-search-bar"
              style={{ width: '100%', maxWidth: '760px', marginBottom: '20px' }}
            >
              <div className="nx-input-group" style={{ flex: 1.5 }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" style={{ color: 'var(--nx-ink-subtle)', flexShrink: 0 }}>
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
                <input
                  type="search"
                  className="nx-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Métier, compétence ou entreprise..."
                  aria-label="Rechercher un poste ou une compétence"
                />
              </div>
              <div className="nx-vdiv" />
              <div className="nx-input-group" style={{ flex: 0.9 }}>
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" style={{ color: 'var(--nx-ink-subtle)', flexShrink: 0 }}>
                  <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                  <circle cx="12" cy="10" r="3" />
                </svg>
                <input
                  type="text"
                  className="nx-input"
                  value={cityQuery}
                  onChange={(e) => setCityQuery(e.target.value)}
                  placeholder="Casablanca, Rabat, Remote..."
                  aria-label="Ville ou télétravail"
                />
              </div>
              <button type="submit" className="nx-btn-primary" style={{ padding: '12px 26px' }}>
                Rechercher
              </button>
            </form>

            {/* Quick Topic Chips */}
            <div className="nx-chip-row" style={{ justifyContent: 'center' }}>
              {[
                { label: 'Cybersécurité', href: '/jobs?q=Cybersécurité' },
                { label: 'Full-Stack', href: '/jobs?q=Full-Stack' },
                { label: 'Data & Tech', href: '/jobs?q=Data' },
                { label: 'Casablanca & Rabat', href: '/jobs?city=Rabat' },
                { label: 'Télétravail', href: '/jobs?q=remote' },
              ].map((topic) => (
                <Link key={topic.label} href={topic.href} className="nx-chip">
                  {topic.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 2. EDITORIAL VISUAL UNIVERSES (ATTRACTIVE PHOTOGRAPHY SHOWCASE)     */}
      {/* =================================================================== */}
      <section className="nx-section">
        <div className="nx-wrap">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '20px', flexWrap: 'wrap' }}>
            <div style={{ maxWidth: '620px' }}>
              <div className="nx-sec-label">Explorer par univers</div>
              <h2 className="nx-h2">
                Choisissez votre prochaine{' '}
                <span className="nx-serif">destination professionnelle.</span>
              </h2>
            </div>
            <Link href="/jobs" className="nx-btn-secondary">
              Tout explorer &rarr;
            </Link>
          </div>

          <div className="nx-pillars-grid">
            {EDITORIAL_UNIVERSES.map((item) => (
              <Link
                key={item.title}
                href={item.href}
                style={{
                  position: 'relative',
                  borderRadius: '26px',
                  overflow: 'hidden',
                  minHeight: '340px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'flex-end',
                  textDecoration: 'none',
                  border: '1px solid var(--nx-border)',
                  boxShadow: 'var(--shadow-md)',
                  background: '#161618',
                  transition: 'transform 0.25s ease, box-shadow 0.25s ease',
                }}
              >
                <img
                  src={item.image}
                  alt={item.alt}
                  style={{
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    transition: 'transform 0.55s ease',
                  }}
                />
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background:
                      'linear-gradient(180deg, rgba(16,16,18,0.08) 15%, rgba(16,16,18,0.52) 55%, rgba(16,16,18,0.92) 100%)',
                  }}
                />
                <div style={{ position: 'relative', zIndex: 1, padding: '28px', color: '#FAF8F4' }}>
                  <div
                    style={{
                      display: 'inline-block',
                      padding: '4px 11px',
                      borderRadius: '999px',
                      background: 'rgba(250, 248, 244, 0.14)',
                      backdropFilter: 'blur(8px)',
                      border: '1px solid rgba(250, 248, 244, 0.22)',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      letterSpacing: '0.08em',
                      textTransform: 'uppercase',
                      color: '#F5C98B',
                      marginBottom: '12px',
                    }}
                  >
                    {item.tag}
                  </div>
                  <h3 style={{ margin: '0 0 8px', fontSize: '1.48rem', fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.15 }}>
                    {item.title}
                  </h3>
                  <p style={{ margin: '0 0 16px', fontSize: '0.9rem', lineHeight: 1.58, color: 'rgba(250, 248, 244, 0.84)', maxWidth: '420px' }}>
                    {item.subtitle}
                  </p>
                  <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#F5C98B' }}>
                    Découvrir &rarr;
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 3. TWO TAILORED SPACES (TALENTS vs VERIFIED EMPLOYERS)              */}
      {/* =================================================================== */}
      <section className="nx-section">
        <div className="nx-wrap">
          <div style={{ maxWidth: '620px' }}>
            <div className="nx-sec-label">Deux espaces dédiés</div>
            <h2 className="nx-h2">
              Conçu pour les talents{' '}
              <span className="nx-serif">comme pour les équipes.</span>
            </h2>
          </div>

          <div className="nx-dual-grid">
            {/* Talents Card */}
            <div className="nx-dual-card">
              <div className="nx-dual-media">
                <img src="/images/home/talent-studio.jpg" alt="Candidat préparant sa prochaine étape de carrière" />
                <div className="nx-dual-media-scrim" />
                <div className="nx-mosaic-caption">
                  <span className="nx-mosaic-pill">Candidats</span>
                  <div style={{ fontFamily: "'Instrument Serif', Georgia, serif", fontStyle: 'italic', fontSize: '1.85rem', lineHeight: 1.08 }}>
                    Votre carrière, à votre rythme
                  </div>
                </div>
              </div>

              <div className="nx-dual-body">
                <ul className="nx-check-list">
                  <li>
                    <span className="nx-check-dot">✓</span>
                    <span>Préparation d&apos;entretiens structurée et suivi clair de chaque échange.</span>
                  </li>
                  <li>
                    <span className="nx-check-dot">✓</span>
                    <span>Veille automatique continue avec alertes ciblées selon vos critères.</span>
                  </li>
                  <li>
                    <span className="nx-check-dot">✓</span>
                    <span>Mode Discret natif : votre identité reste protégée jusqu&apos;à votre accord.</span>
                  </li>
                </ul>

                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <Link href="/candidate/signup" className="nx-btn-primary">
                    Créer mon espace candidat
                  </Link>
                  <Link href="/analyze-cv" className="nx-btn-secondary">
                    Tester mon CV
                  </Link>
                </div>
              </div>
            </div>

            {/* Recruiters Card */}
            <div className="nx-dual-card">
              <div className="nx-dual-media">
                <img src="/images/home/track-leadership.jpg" alt="Équipe de recrutement collaborant dans un bureau lumineux" />
                <div className="nx-dual-media-scrim" />
                <div className="nx-mosaic-caption">
                  <span className="nx-mosaic-pill">Entreprises vérifiées</span>
                  <div style={{ fontFamily: "'Instrument Serif', Georgia, serif", fontStyle: 'italic', fontSize: '1.85rem', lineHeight: 1.08 }}>
                    Recrutez avec exigence
                  </div>
                </div>
              </div>

              <div className="nx-dual-body">
                <ul className="nx-check-list">
                  <li>
                    <span className="nx-check-dot">✓</span>
                    <span>Publication strictement réservée aux employeurs identifiés (zéro annonce anonyme).</span>
                  </li>
                  <li>
                    <span className="nx-check-dot">✓</span>
                    <span>Qualification rapide sur les compétences réelles et la compatibilité métier.</span>
                  </li>
                  <li>
                    <span className="nx-check-dot">✓</span>
                    <span>Messagerie directe et suivi des entretiens centralisés dans un seul espace.</span>
                  </li>
                </ul>

                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <Link href="/recruiter/signup" className="nx-btn-primary">
                    Ouvrir un espace entreprise
                  </Link>
                  <Link href="/recruiter" className="nx-btn-secondary">
                    Accéder au portail
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 4. SINGLE SERENE EDITORIAL STATEMENT BAND                           */}
      {/* =================================================================== */}
      <section className="nx-contrast-band" style={{ borderBottom: 'none' }}>
        <div className="nx-wrap">
          <div className="nx-contrast-grid">
            <div className="nx-contrast-photo">
              <img
                src="/images/home/culture-studio.jpg"
                alt="Studio de travail chaleureux et contemporain"
              />
            </div>

            <div>
              <div className="nx-sec-label">Notre manifeste</div>
              <h2 className="nx-h2">
                Moins de bruit,{' '}
                <span className="nx-serif">plus de justesse.</span>
              </h2>
              <p className="nx-sec-lead" style={{ marginBottom: '28px' }}>
                SmartMatch Nexus réunit transparence légale, confidentialité maîtrisée et accès ouvert pour replacer la qualité humaine au cœur de chaque rencontre professionnelle.
              </p>

              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                <Link href="/security" className="nx-btn-primary">
                  Centre de Confidentialité
                </Link>
                <Link href="/about" className="nx-btn-secondary">
                  Découvrir notre vision
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
