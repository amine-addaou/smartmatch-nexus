'use client'

import { useState } from 'react'
import Link from 'next/link'

const FEATURE_TABS = [
  {
    id: 'career-ai',
    kicker: 'Intelligence Carrière',
    title: 'Préparez chaque étape avec un accompagnement intelligent',
    subtitle: 'Comprenez votre vraie valeur sur le marché, améliorez votre CV et entraînez-vous aux entretiens avant le jour J.',
    image: '/images/home/talent-studio.jpg',
    alt: 'Professionnel préparant sa carrière dans un studio lumineux',
    points: [
      'Lecture automatique de votre CV (PDF ou DOCX) avec validation complète de chaque compétence.',
      'Analyse claire de votre compatibilité sur chaque offre : points forts et compétences à renforcer.',
      'Simulation d’entretien structurée (méthode STAR) avec retours personnalisés en temps réel.',
    ],
    primaryCta: { label: 'Créer mon profil candidat', href: '/candidate/signup' },
    secondaryCta: { label: 'Parcourir les offres', href: '/jobs' },
  },
  {
    id: 'network',
    kicker: 'Réseau Professionnel',
    title: 'Échangez directement avec les équipes qui recrutent',
    subtitle: 'Un réseau professionnel sobre et utile : partagez vos projets, suivez des entreprises et discutez sans intermédiaire.',
    image: '/images/home/community-loft.jpg',
    alt: 'Professionnels échangeant dans un loft contemporain',
    points: [
      'Fil d’actualité dédié aux retours d’expérience, projets techniques et opportunités vérifiées.',
      'Messagerie directe en temps réel avec accusés de lecture et protection anti-spam.',
      'Vitrines entreprises claires pour découvrir la culture et les équipes avant de postuler.',
    ],
    primaryCta: { label: 'Rejoindre SmartMatch Nexus', href: '/register' },
    secondaryCta: { label: 'Voir les entreprises', href: '/companies' },
  },
  {
    id: 'automations',
    kicker: 'Automatisations 24/7',
    title: 'Laissez la plateforme veiller pour vous',
    subtitle: 'Configurez vos critères une seule fois : ville, contrat, télétravail et compétences. SmartMatch Nexus s’occupe du reste.',
    image: '/images/home/track-tech.jpg',
    alt: 'Équipe concevant des workflows automatisés',
    points: [
      'Règles visuelles simples (conditions ET / OU) sans aucune compétence technique requise.',
      'Alertes instantanées dans l’application et par email dès qu’une offre pertinente apparaît.',
      'Protection anti-doublons et journal complet de chaque exécution automatique.',
    ],
    primaryCta: { label: 'Activer mon espace gratuit', href: '/register' },
    secondaryCta: { label: 'Explorer les postes ouverts', href: '/jobs' },
  },
  {
    id: 'recruiting',
    kicker: 'Recrutement & Confidentialité',
    title: 'Recrutez sur les compétences, protégez la vie privée',
    subtitle: 'Les talents gardent le contrôle de leur identité jusqu’à leur accord ; les recruteurs qualifient plus vite et sans biais.',
    image: '/images/home/track-leadership.jpg',
    alt: 'Équipe de direction et recrutement en réunion',
    points: [
      'Mode Discret côté serveur : nom, email et employeur actuel masqués jusqu’au consentement.',
      'Pipeline recruteur intégré : suivi des candidatures, entretiens et grilles d’évaluation.',
      'Export des données et gestion transparente des préférences dans Sécurité & Confidentialité.',
    ],
    primaryCta: { label: 'Ouvrir l’espace recruteur', href: '/recruiter/signup' },
    secondaryCta: { label: 'Sécurité & Confidentialité', href: '/security' },
  },
] as const

export default function FeaturesPage() {
  const [activeId, setActiveId] = useState<string>(FEATURE_TABS[0].id)
  const activeTab = FEATURE_TABS.find((t) => t.id === activeId) ?? FEATURE_TABS[0]

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'transparent',
      }}
    >
      {/* Editorial Hero */}
      <section style={{ maxWidth: '1200px', margin: '0 auto', padding: '64px 24px 44px', textAlign: 'center' }}>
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
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
            marginBottom: '18px',
          }}
        >
          Fonctionnalités SmartMatch Nexus
        </div>

        <h1
          style={{
            margin: '0 auto 16px',
            maxWidth: '780px',
            fontSize: 'clamp(2.2rem, 4.4vw, 3.6rem)',
            fontWeight: 800,
            lineHeight: 1.06,
            letterSpacing: '-0.035em',
            color: 'var(--text-primary)',
          }}
        >
          Tout ce qu&apos;il faut pour faire avancer votre{' '}
          <span style={{ fontFamily: "'Instrument Serif', Georgia, serif", fontStyle: 'italic', fontWeight: 400, color: 'var(--accent-warm)' }}>
            trajectoire.
          </span>
        </h1>

        <p style={{ margin: '0 auto', maxWidth: '620px', fontSize: '1.05rem', lineHeight: 1.7, color: 'var(--text-secondary)' }}>
          Découvrez comment notre moteur intelligent, nos automatisations et notre réseau professionnel fonctionnent ensemble — sans abonnement caché.
        </p>

        {/* Interactive Feature Switcher Pills */}
        <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '34px' }}>
          {FEATURE_TABS.map((tab) => {
            const selected = tab.id === activeTab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveId(tab.id)}
                style={{
                  padding: '10px 18px',
                  borderRadius: '999px',
                  border: selected ? '1px solid var(--text-primary)' : '1px solid var(--border-default)',
                  background: selected ? 'var(--text-primary)' : 'var(--bg-secondary)',
                  color: selected ? 'var(--bg-primary)' : 'var(--text-secondary)',
                  fontSize: '0.86rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.18s ease',
                }}
              >
                {tab.kicker}
              </button>
            )
          })}
        </div>
      </section>

      {/* Active Interactive Feature Spotlight */}
      <section style={{ maxWidth: '1200px', margin: '0 auto', padding: '0 24px 64px' }}>
        <div
          id={activeTab.id}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
            gap: '36px',
            alignItems: 'center',
            padding: '32px',
            borderRadius: '28px',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-default)',
            boxShadow: 'var(--shadow-lg)',
          }}
        >
          <div style={{ borderRadius: '20px', overflow: 'hidden', aspectRatio: '16 / 11', border: '1px solid var(--border-subtle)' }}>
            <img
              src={activeTab.image}
              alt={activeTab.alt}
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
          </div>

          <div>
            <div style={{ fontSize: '0.76rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.09em', color: 'var(--accent-warm)', marginBottom: '10px' }}>
              {activeTab.kicker}
            </div>
            <h2 style={{ margin: '0 0 12px', fontSize: 'clamp(1.6rem, 2.6vw, 2.2rem)', fontWeight: 800, lineHeight: 1.15, letterSpacing: '-0.025em', color: 'var(--text-primary)' }}>
              {activeTab.title}
            </h2>
            <p style={{ margin: '0 0 22px', fontSize: '0.96rem', lineHeight: 1.68, color: 'var(--text-secondary)' }}>
              {activeTab.subtitle}
            </p>

            <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 28px', display: 'grid', gap: '12px' }}>
              {activeTab.points.map((pt) => (
                <li key={pt} style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', fontSize: '0.92rem', lineHeight: 1.55, color: 'var(--text-primary)' }}>
                  <span
                    style={{
                      width: '20px',
                      height: '20px',
                      borderRadius: '50%',
                      background: 'var(--accent-soft)',
                      color: 'var(--accent-warm)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      flexShrink: 0,
                      marginTop: '2px',
                    }}
                  >
                    ✓
                  </span>
                  <span>{pt}</span>
                </li>
              ))}
            </ul>

            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              <Link href={activeTab.primaryCta.href} className="btn btn-primary" style={{ padding: '12px 22px', borderRadius: '11px', textDecoration: 'none' }}>
                {activeTab.primaryCta.label}
              </Link>
              <Link href={activeTab.secondaryCta.href} className="btn btn-secondary" style={{ padding: '12px 20px', borderRadius: '11px', textDecoration: 'none' }}>
                {activeTab.secondaryCta.label}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Complete 4-Card Overview Grid with Anchor Links */}
      <section style={{ maxWidth: '1200px', margin: '0 auto', padding: '0 24px 96px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '20px' }}>
          {FEATURE_TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveId(item.id)
                window.scrollTo({ top: 140, behavior: 'smooth' })
              }}
              style={{
                textAlign: 'left',
                padding: '24px',
                borderRadius: '20px',
                border: item.id === activeTab.id ? '1.5px solid var(--accent-warm)' : '1px solid var(--border-default)',
                background: 'var(--bg-secondary)',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '14px',
                boxShadow: 'var(--shadow-sm)',
              }}
            >
              <div>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--accent-warm)', marginBottom: '8px' }}>
                  {item.kicker}
                </div>
                <h3 style={{ margin: '0 0 8px', fontSize: '1.08rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.3 }}>
                  {item.title}
                </h3>
                <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  {item.subtitle}
                </p>
              </div>
              <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--accent-warm)' }}>
                Voir le détail &rarr;
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}
