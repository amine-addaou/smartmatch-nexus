'use client'

// ==============================================================================
// SmartMatch Nexus — Editorial Role Selection Hub (/register)
// ==============================================================================

import { useEffect, Suspense } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { BrandLogo } from '@/components/BrandLogo'

function RegisterHubContent() {
  const router = useRouter()
  const searchParams = useSearchParams()

  useEffect(() => {
    const role = searchParams.get('role')
    if (role === 'recruiter') {
      router.replace('/recruiter/signup')
    } else if (role === 'candidate') {
      router.replace('/candidate/signup')
    }
  }, [searchParams, router])

  return (
    <div
      style={{
        minHeight: 'calc(100vh - 64px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '44px 20px',
        background:
          'radial-gradient(60% 50% at 85% 15%, rgba(229, 195, 123, 0.14), transparent 70%), var(--bg-primary)',
      }}
    >
      <div style={{ maxWidth: '960px', width: '100%' }}>
        <div style={{ textAlign: 'center', marginBottom: '40px' }}>
          <div style={{ display: 'inline-block', marginBottom: '16px' }}>
            <BrandLogo size={42} showText={true} />
          </div>
          <h1
            style={{
              fontSize: 'clamp(2rem, 3.8vw, 2.85rem)',
              fontWeight: 800,
              color: 'var(--text-primary)',
              margin: '0 0 12px',
              letterSpacing: '-0.03em',
            }}
          >
            Rejoignez SmartMatch{' '}
            <span style={{ fontFamily: "'Instrument Serif', Georgia, serif", fontStyle: 'italic', fontWeight: 400, color: 'var(--accent-warm)' }}>
              Nexus.
            </span>
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '1.02rem', maxWidth: '580px', margin: '0 auto', lineHeight: 1.65 }}>
            Choisissez l&apos;espace adapté à votre objectif pour accéder immédiatement à tous vos outils.
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '26px' }}>
          {/* Candidate Card */}
          <Link
            href="/candidate/signup"
            style={{
              display: 'flex',
              flexDirection: 'column',
              textDecoration: 'none',
              borderRadius: '24px',
              overflow: 'hidden',
              border: '1px solid var(--border-default)',
              background: 'var(--bg-secondary)',
              boxShadow: 'var(--shadow-md)',
              transition: 'transform 0.22s ease, border-color 0.22s ease',
            }}
          >
            <div style={{ position: 'relative', aspectRatio: '16 / 9', overflow: 'hidden' }}>
              <img
                src="/images/home/talent-studio.jpg"
                alt="Espace Candidat SmartMatch Nexus"
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
              />
              <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(10,10,12,0.75) 0%, transparent 65%)' }} />
              <span
                style={{
                  position: 'absolute',
                  left: '18px',
                  bottom: '16px',
                  padding: '5px 12px',
                  borderRadius: '999px',
                  background: 'rgba(16,17,21,0.76)',
                  color: '#e5c37b',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                }}
              >
                Espace Talents
              </span>
            </div>

            <div style={{ padding: '26px 28px 28px', display: 'flex', flexDirection: 'column', gap: '12px', flex: 1 }}>
              <h2 style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                Je suis un Candidat
              </h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', lineHeight: 1.62, margin: 0, flex: 1 }}>
                Importez votre CV, activez la confidentialité avancée, préparez vos entretiens et recevez les offres alignées avec votre profil.
              </p>
              <span style={{ color: 'var(--accent-warm)', fontWeight: 700, fontSize: '0.92rem', marginTop: '8px' }}>
                Créer mon profil Candidat &rarr;
              </span>
            </div>
          </Link>

          {/* Recruiter Card */}
          <Link
            href="/recruiter/signup"
            style={{
              display: 'flex',
              flexDirection: 'column',
              textDecoration: 'none',
              borderRadius: '24px',
              overflow: 'hidden',
              border: '1px solid var(--border-default)',
              background: 'var(--bg-secondary)',
              boxShadow: 'var(--shadow-md)',
              transition: 'transform 0.22s ease, border-color 0.22s ease',
            }}
          >
            <div style={{ position: 'relative', aspectRatio: '16 / 9', overflow: 'hidden' }}>
              <img
                src="/images/home/track-leadership.jpg"
                alt="Espace Recruteur SmartMatch Nexus"
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
              />
              <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(10,10,12,0.75) 0%, transparent 65%)' }} />
              <span
                style={{
                  position: 'absolute',
                  left: '18px',
                  bottom: '16px',
                  padding: '5px 12px',
                  borderRadius: '999px',
                  background: 'rgba(16,17,21,0.76)',
                  color: '#e5c37b',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                }}
              >
                Suite Entreprises
              </span>
            </div>

            <div style={{ padding: '26px 28px 28px', display: 'flex', flexDirection: 'column', gap: '12px', flex: 1 }}>
              <h2 style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                Je suis un Recruteur
              </h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', lineHeight: 1.62, margin: 0, flex: 1 }}>
                Créez votre vitrine entreprise, publiez vos offres, qualifiez les talents par compétences et pilotez votre pipeline sans outil tiers.
              </p>
              <span style={{ color: 'var(--accent-warm)', fontWeight: 700, fontSize: '0.92rem', marginTop: '8px' }}>
                Créer un compte Entreprise &rarr;
              </span>
            </div>
          </Link>
        </div>

        <div style={{ textAlign: 'center', marginTop: '34px', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
          Vous avez déjà un compte ?{' '}
          <Link href="/login" style={{ color: 'var(--accent-warm)', fontWeight: 700, textDecoration: 'none' }}>
            Se connecter
          </Link>
        </div>
      </div>
    </div>
  )
}

export default function RegisterHubPage() {
  return (
    <Suspense fallback={<div style={{ padding: '80px', textAlign: 'center', color: 'var(--text-secondary)' }}>Chargement...</div>}>
      <RegisterHubContent />
    </Suspense>
  )
}
