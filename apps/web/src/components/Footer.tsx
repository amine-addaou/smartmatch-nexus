'use client'

import Link from 'next/link'
import { BrandLogo } from './BrandLogo'

export function Footer() {
  return (
    <footer
      style={{
        position: 'relative',
        zIndex: 2,
        borderTop: '1px solid var(--border-default)',
        background: 'var(--bg-secondary)',
        padding: '64px 24px 36px',
        marginTop: 'auto',
      }}
    >
      <div style={{ maxWidth: '1240px', margin: '0 auto' }}>
        {/* Main 4-Column Editorial Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '36px',
            marginBottom: '44px',
          }}
        >
          <div>
            <BrandLogo size={32} showText={true} />
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.86rem', lineHeight: 1.65, marginTop: '14px', maxWidth: '280px' }}>
              Écosystème moderne de carrière, de recrutement transparent et de réseau professionnel pour le Maroc, l&apos;Europe et le travail à distance.
            </p>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '14px' }}>
              {['Maroc', 'Europe', 'Remote'].map((region) => (
                <span
                  key={region}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '999px',
                    background: 'var(--bg-tertiary)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    color: 'var(--text-secondary)',
                  }}
                >
                  {region}
                </span>
              ))}
            </div>
          </div>

          <div>
            <div style={footerTitleStyle}>Découvrir</div>
            <div style={footerListStyle}>
              <Link href="/jobs" style={footerLinkStyle}>Offres d&apos;emploi en direct</Link>
              <Link href="/analyze-cv" style={footerLinkStyle}>Analyser mon CV (sans compte)</Link>
              <Link href="/companies" style={footerLinkStyle}>Entreprises qui recrutent</Link>
              <Link href="/features" style={footerLinkStyle}>Fonctionnalités</Link>
            </div>
          </div>

          <div>
            <div style={footerTitleStyle}>Espaces dédiés</div>
            <div style={footerListStyle}>
              <Link href="/candidate" style={footerLinkStyle}>Espace Candidat</Link>
              <Link href="/recruiter" style={footerLinkStyle}>Espace Recruteur</Link>
              <Link href="/register" style={footerLinkStyle}>Créer un compte gratuit</Link>
              <Link href="/login" style={footerLinkStyle}>Connexion</Link>
            </div>
          </div>

          <div>
            <div style={footerTitleStyle}>Confiance &amp; Légal</div>
            <div style={footerListStyle}>
              <Link href="/security" style={footerLinkStyle}>Centre de Confidentialité</Link>
              <Link href="/privacy" style={footerLinkStyle}>Politique de confidentialité</Link>
              <Link href="/terms" style={footerLinkStyle}>Conditions d&apos;utilisation</Link>
              <Link href="/about" style={footerLinkStyle}>À propos de SmartMatch Nexus</Link>
            </div>
          </div>
        </div>

        {/* Bottom Legal & Brand Bar */}
        <div
          style={{
            borderTop: '1px solid var(--border-subtle)',
            paddingTop: '22px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
            fontSize: '0.8rem',
            color: 'var(--text-muted)',
          }}
        >
          <span>&copy; {new Date().getFullYear()} SmartMatch Nexus &mdash; Tous droits réservés.</span>
          <span>Transparence &middot; Mode Discret &middot; Accès ouvert</span>
        </div>
      </div>
    </footer>
  )
}

const footerTitleStyle: React.CSSProperties = {
  fontWeight: 700,
  fontSize: '0.76rem',
  letterSpacing: '0.09em',
  textTransform: 'uppercase',
  marginBottom: '14px',
  color: 'var(--accent-warm)',
}

const footerListStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '10px',
}

const footerLinkStyle: React.CSSProperties = {
  color: 'var(--text-secondary)',
  textDecoration: 'none',
  fontSize: '0.86rem',
  fontWeight: 500,
}
