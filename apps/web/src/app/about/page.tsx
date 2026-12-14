import Link from 'next/link'

const PILLARS = [
  {
    number: '01',
    title: 'Clarté plutôt que volume',
    desc: 'Au lieu d’accumuler des milliers d’annonces imprécises, nous mettons en avant des opportunités réelles, structurées et accompagnées d’une lecture transparente de votre compatibilité.',
  },
  {
    number: '02',
    title: 'Ancrage Maroc & ouverture internationale',
    desc: 'Conçue pour relier les talents de Casablanca, Rabat, Tanger, Marrakech, Fès et de tout le Maroc aux meilleures équipes locales, européennes et en télétravail.',
  },
  {
    number: '03',
    title: 'Confiance réciproque par conception',
    desc: 'Mode Discret natif pour les candidats qui souhaitent explorer sereinement, et vérification légale stricte pour chaque entreprise qui publie un poste.',
  },
]

export default function AboutPage() {
  return (
    <div style={{ maxWidth: '1160px', margin: '0 auto', padding: '56px 24px 104px' }}>
      {/* Editorial Magazine Hero */}
      <section
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))',
          gap: '44px',
          alignItems: 'center',
          marginBottom: '68px',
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
            À propos de SmartMatch Nexus
          </div>

          <h1
            style={{
              margin: '0 0 18px',
              fontSize: 'clamp(2.25rem, 4.3vw, 3.55rem)',
              fontWeight: 800,
              lineHeight: 1.05,
              letterSpacing: '-0.035em',
              color: 'var(--text-primary)',
            }}
          >
            Redonner de l&apos;exigence et de la{' '}
            <span
              style={{
                fontFamily: "'Instrument Serif', Georgia, serif",
                fontStyle: 'italic',
                fontWeight: 400,
                color: 'var(--accent-warm)',
              }}
            >
              justesse au recrutement.
            </span>
          </h1>

          <p style={{ margin: '0 0 28px', fontSize: '1.02rem', lineHeight: 1.75, color: 'var(--text-secondary)' }}>
            SmartMatch Nexus est né d&apos;un constat simple : chercher un poste ou recruter un talent ne devrait ni
            être opaque, ni envahissant, ni réservé à des plateformes fermées. Nous réunissons analyse intelligente de
            parcours, recherche d&apos;opportunités en temps réel et protection d&apos;identité dans un même espace clair.
          </p>

          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <Link
              href="/analyze-cv"
              style={{
                padding: '12px 22px',
                borderRadius: '11px',
                background: 'var(--text-primary)',
                color: 'var(--bg-primary)',
                fontWeight: 700,
                fontSize: '0.88rem',
                textDecoration: 'none',
              }}
            >
              Analyser mon CV gratuitement
            </Link>
            <Link
              href="/companies"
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
              Découvrir les entreprises
            </Link>
          </div>
        </div>

        {/* Bespoke Editorial Photo */}
        <div
          style={{
            borderRadius: '28px',
            overflow: 'hidden',
            border: '1px solid var(--border-default)',
            boxShadow: 'var(--shadow-lg)',
            minHeight: '360px',
          }}
        >
          <img
            src="/images/home/community-loft.jpg"
            alt="Collaboration et échange professionnel dans un espace lumineux"
            style={{
              width: '100%',
              height: '100%',
              minHeight: '360px',
              objectFit: 'cover',
              display: 'block',
            }}
          />
        </div>
      </section>

      {/* 3 Vision Pillars */}
      <section style={{ marginBottom: '64px' }}>
        <div style={{ marginBottom: '26px' }}>
          <div style={{ fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.09em', color: 'var(--accent-warm)', marginBottom: '8px' }}>
            Notre vision
          </div>
          <h2 style={{ margin: 0, fontSize: 'clamp(1.65rem, 3vw, 2.35rem)', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.025em' }}>
            Trois principes qui guident chaque détail
          </h2>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(270px, 1fr))',
            gap: '22px',
          }}
        >
          {PILLARS.map((item) => (
            <div
              key={item.number}
              style={{
                padding: '30px',
                borderRadius: '24px',
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-default)',
                boxShadow: 'var(--shadow-sm)',
              }}
            >
              <div
                style={{
                  fontFamily: "'Instrument Serif', Georgia, serif",
                  fontStyle: 'italic',
                  fontSize: '2rem',
                  color: 'var(--accent-warm)',
                  marginBottom: '12px',
                  lineHeight: 1,
                }}
              >
                {item.number}
              </div>
              <h3 style={{ margin: '0 0 10px', fontSize: '1.18rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                {item.title}
              </h3>
              <p style={{ margin: 0, fontSize: '0.93rem', lineHeight: 1.68, color: 'var(--text-secondary)' }}>
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Editorial Closing Feature Banner */}
      <section
        style={{
          position: 'relative',
          borderRadius: '28px',
          overflow: 'hidden',
          border: '1px solid var(--border-default)',
          minHeight: '280px',
          display: 'flex',
          alignItems: 'center',
          background: '#161618',
        }}
      >
        <img
          src="/images/home/talent-studio.jpg"
          alt="Professionnel préparant sa prochaine étape de carrière"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            opacity: 0.34,
          }}
        />
        <div
          style={{
            position: 'relative',
            zIndex: 1,
            padding: '44px 40px',
            width: '100%',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '24px',
            flexWrap: 'wrap',
            color: '#FAF8F4',
          }}
        >
          <div style={{ maxWidth: '580px' }}>
            <div style={{ fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.09em', color: '#F5C98B', marginBottom: '10px' }}>
              Accès libre &amp; transparent
            </div>
            <h2 style={{ margin: '0 0 10px', fontSize: 'clamp(1.55rem, 2.8vw, 2.2rem)', fontWeight: 800, lineHeight: 1.15 }}>
              Prêt à découvrir des opportunités à votre mesure ?
            </h2>
            <p style={{ margin: 0, fontSize: '0.96rem', lineHeight: 1.65, color: 'rgba(250, 248, 244, 0.84)' }}>
              Explorez les offres en direct, préparez vos entretiens et gardez la maîtrise totale de votre identité.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <Link
              href="/jobs"
              style={{
                padding: '13px 22px',
                borderRadius: '11px',
                background: '#FAF8F4',
                color: '#121214',
                fontWeight: 700,
                fontSize: '0.9rem',
                textDecoration: 'none',
              }}
            >
              Explorer les offres
            </Link>
            <Link
              href="/security"
              style={{
                padding: '13px 22px',
                borderRadius: '11px',
                border: '1px solid rgba(250, 248, 244, 0.35)',
                color: '#FAF8F4',
                fontWeight: 700,
                fontSize: '0.9rem',
                textDecoration: 'none',
              }}
            >
              Centre de Confidentialité
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
