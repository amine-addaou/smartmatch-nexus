import Link from 'next/link'

const TERMS_ARTICLES = [
  {
    number: '01',
    title: 'Accès ouvert et gratuité de la plateforme',
    body: 'SmartMatch Nexus offre un accès libre et gratuit aux candidats comme aux entreprises pour la création de profil, l’analyse de CV, l’exploration des offres d’emploi en direct, les échanges directs et le suivi des candidatures.',
  },
  {
    number: '02',
    title: 'Vérification légale des employeurs — Zéro publication anonyme',
    body: 'Afin de protéger les candidats contre les annonces frauduleuses ou trompeuses, toute publication d’offre d’emploi exige une authentification vérifiée ainsi que l’identification complète de l’organisation recruteuse (raison sociale, localisation et identifiant légal tel que ICE, RC ou SIRET). Toute tentative de publication anonyme ou trompeuse est refusée.',
  },
  {
    number: '03',
    title: 'Charte d’équité et de non-discrimination',
    body: 'Les entreprises et recruteurs s’engagent à évaluer chaque candidature exclusivement sur les compétences, l’expérience professionnelle et l’adéquation objective avec le poste proposé, dans le strict respect du Mode Discret et des lois en vigueur.',
  },
  {
    number: '04',
    title: 'Transparence des analyses et recommandations',
    body: 'Les scores de compatibilité, synthèses de CV et pistes de préparation d’entretien constituent des outils d’aide à la décision. Ils restent toujours vérifiables, ajustables et soumis au libre arbitre de l’utilisateur avant toute candidature ou prise de contact.',
  },
  {
    number: '05',
    title: 'Responsabilité et sincérité des informations',
    body: 'Chaque membre — candidat ou représentant d’entreprise — demeure responsable de l’exactitude des informations publiées sur son profil ou dans ses offres. SmartMatch Nexus se réserve le droit de suspendre tout compte contrevenant à la sécurité ou à l’intégrité de la communauté.',
  },
  {
    number: '06',
    title: 'Propriété des contenus et portabilité',
    body: 'Vous conservez l’entière propriété intellectuelle de votre CV, de vos documents et de vos messages. Vous pouvez à tout moment récupérer vos données ou clôturer votre compte depuis le Centre de Confidentialité.',
  },
]

export default function TermsPage() {
  return (
    <div style={{ maxWidth: '1040px', margin: '0 auto', padding: '56px 24px 104px' }}>
      {/* Editorial Header */}
      <header style={{ maxWidth: '760px', marginBottom: '44px' }}>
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
            marginBottom: '18px',
          }}
        >
          Cadre d&apos;utilisation &amp; Charte de Confiance
        </div>

        <h1
          style={{
            margin: '0 0 16px',
            fontSize: 'clamp(2.1rem, 4vw, 3.25rem)',
            fontWeight: 800,
            lineHeight: 1.07,
            letterSpacing: '-0.035em',
            color: 'var(--text-primary)',
          }}
        >
          Conditions Générales{' '}
          <span
            style={{
              fontFamily: "'Instrument Serif', Georgia, serif",
              fontStyle: 'italic',
              fontWeight: 400,
              color: 'var(--accent-warm)',
            }}
          >
            d&apos;Utilisation.
          </span>
        </h1>

        <p style={{ margin: 0, fontSize: '1.02rem', lineHeight: 1.72, color: 'var(--text-secondary)' }}>
          Des règles simples, transparentes et protectrices pour garantir un espace professionnel fiable aux talents
          et aux organisations qui recrutent.
        </p>
      </header>

      {/* Summary Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '16px',
          marginBottom: '44px',
        }}
      >
        {[
          { k: 'Accès ouvert', v: 'Gratuit pour les candidats et les entreprises' },
          { k: 'Identité vérifiée', v: 'Aucune offre d’emploi anonyme autorisée' },
          { k: 'Équité', v: 'Évaluation fondée sur les compétences réelles' },
        ].map((item) => (
          <div
            key={item.k}
            style={{
              padding: '20px 22px',
              borderRadius: '20px',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-default)',
            }}
          >
            <div style={{ fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--accent-warm)', marginBottom: '6px' }}>
              {item.k}
            </div>
            <div style={{ fontSize: '0.92rem', fontWeight: 600, color: 'var(--text-primary)', lineHeight: 1.5 }}>
              {item.v}
            </div>
          </div>
        ))}
      </div>

      {/* Articles Grid */}
      <div style={{ display: 'grid', gap: '18px', marginBottom: '48px' }}>
        {TERMS_ARTICLES.map((art) => (
          <article
            key={art.number}
            style={{
              padding: '28px 34px',
              borderRadius: '24px',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-default)',
              boxShadow: 'var(--shadow-sm)',
              display: 'grid',
              gridTemplateColumns: 'minmax(48px, auto) 1fr',
              gap: '22px',
              alignItems: 'start',
            }}
          >
            <div
              style={{
                fontFamily: "'Instrument Serif', Georgia, serif",
                fontStyle: 'italic',
                fontSize: '2.05rem',
                lineHeight: 1,
                color: 'var(--accent-warm)',
              }}
            >
              {art.number}
            </div>
            <div>
              <h2 style={{ margin: '0 0 8px', fontSize: '1.22rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                {art.title}
              </h2>
              <p style={{ margin: 0, fontSize: '0.95rem', lineHeight: 1.72, color: 'var(--text-secondary)' }}>
                {art.body}
              </p>
            </div>
          </article>
        ))}
      </div>

      {/* Footer Link Bar */}
      <div
        style={{
          padding: '26px 32px',
          borderRadius: '22px',
          background: 'var(--bg-tertiary)',
          border: '1px solid var(--border-default)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '16px',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ fontSize: '0.92rem', color: 'var(--text-secondary)' }}>
          Consultez également notre politique de confidentialité et vos réglages de sécurité personnels.
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <Link
            href="/privacy"
            style={{
              padding: '10px 18px',
              borderRadius: '10px',
              border: '1px solid var(--border-default)',
              background: 'var(--bg-secondary)',
              color: 'var(--text-primary)',
              fontWeight: 700,
              fontSize: '0.86rem',
              textDecoration: 'none',
            }}
          >
            Politique de confidentialité
          </Link>
          <Link
            href="/security"
            style={{
              padding: '10px 18px',
              borderRadius: '10px',
              background: 'var(--text-primary)',
              color: 'var(--bg-primary)',
              fontWeight: 700,
              fontSize: '0.86rem',
              textDecoration: 'none',
            }}
          >
            Centre de Confidentialité
          </Link>
        </div>
      </div>
    </div>
  )
}
