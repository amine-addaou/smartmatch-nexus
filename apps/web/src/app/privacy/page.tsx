import Link from 'next/link'

const PRIVACY_CHAPTERS = [
  {
    number: '01',
    title: 'Principes de collecte et finalités',
    body: 'SmartMatch Nexus collecte exclusivement les informations nécessaires au bon fonctionnement de votre parcours : création de compte, structuration de votre profil professionnel, mise en relation avec des opportunités pertinentes et échanges sécurisés avec les entreprises vérifiées.',
    points: [
      'Identité et coordonnées de contact saisies volontairement par l’utilisateur',
      'Parcours professionnel, compétences, préférences de poste et documents importés (CV)',
      'Historique des candidatures, des messages et des préférences de notification',
    ],
  },
  {
    number: '02',
    title: 'Mode Discret et protection de l’identité',
    body: 'Lorsqu’un candidat active le Mode Discret, ses attributs nominatifs (nom, prénom, adresse e-mail, numéro de téléphone, liens personnels et employeur actuel) sont retirés côté serveur avant toute présentation aux recruteurs.',
    points: [
      'Seuls votre niveau d’expérience, vos compétences et vos attentes restent consultables',
      'Votre identité n’est révélée qu’après votre accord explicite sur une opportunité',
      'Vous pouvez modifier ce statut à tout moment depuis le Centre de Confidentialité',
    ],
  },
  {
    number: '03',
    title: 'Analyse de CV et recommandations',
    body: 'L’analyse automatisée de votre CV a pour unique objectif d’en améliorer la lisibilité, d’identifier vos compétences clés et de vous proposer des postes cohérents. L’outil d’analyse libre sans inscription ne conserve pas vos documents après affichage de votre synthèse.',
    points: [
      'Aucun partage commercial ou revente de votre CV à des tiers',
      'Possibilité de révoquer le traitement automatisé depuis vos préférences',
      'Décisions finales toujours maîtrisées par le candidat et le recruteur',
    ],
  },
  {
    number: '04',
    title: 'Sécurité, conservation et hébergement',
    body: 'Nous appliquons des mesures organisationnelles et techniques strictes pour protéger vos informations contre tout accès non autorisé, toute perte ou toute divulgation accidentelle.',
    points: [
      'Mots de passe protégés par chiffrement irréversible et sessions sécurisées',
      'Conservation limitée à la durée active de votre compte ou aux obligations légales',
      'Purge définitive des données lors d’une demande de clôture de compte',
    ],
  },
  {
    number: '05',
    title: 'Vos droits (Accès, Portabilité, Effacement)',
    body: 'Conformément aux standards internationaux de protection des données (Loi 09-08 au Maroc et RGPD en Europe), vous disposez d’un contrôle permanent et autonome sur vos informations personnelles.',
    points: [
      'Droit d’accès et de rectification directe depuis votre profil',
      'Droit à la portabilité avec téléchargement complet de vos données en un clic',
      'Droit d’opposition, de retrait du consentement et de suppression définitive',
    ],
  },
]

export default function PrivacyPolicyPage() {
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
          Confidentialité &amp; Protection des Données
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
          Politique de{' '}
          <span
            style={{
              fontFamily: "'Instrument Serif', Georgia, serif",
              fontStyle: 'italic',
              fontWeight: 400,
              color: 'var(--accent-warm)',
            }}
          >
            Confidentialité.
          </span>
        </h1>

        <p style={{ margin: 0, fontSize: '1.02rem', lineHeight: 1.72, color: 'var(--text-secondary)' }}>
          Une lecture claire et sans jargon de nos engagements concernant la collecte, la protection et la maîtrise de
          vos données personnelles sur SmartMatch Nexus.
        </p>
      </header>

      {/* 4 Key Commitments Strip */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '16px',
          marginBottom: '44px',
        }}
      >
        {[
          { label: 'Collecte minimale', desc: 'Uniquement l’essentiel à votre carrière' },
          { label: 'Mode Discret natif', desc: 'Identité masquée jusqu’à votre accord' },
          { label: 'Zéro revente', desc: 'Vos profils ne sont jamais commercialisés' },
          { label: 'Contrôle immédiat', desc: 'Export et suppression en un clic' },
        ].map((item) => (
          <div
            key={item.label}
            style={{
              padding: '20px 22px',
              borderRadius: '20px',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-default)',
            }}
          >
            <div style={{ fontWeight: 800, fontSize: '0.96rem', color: 'var(--text-primary)', marginBottom: '4px' }}>
              {item.label}
            </div>
            <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              {item.desc}
            </div>
          </div>
        ))}
      </div>

      {/* Editorial Chapters */}
      <div style={{ display: 'grid', gap: '20px', marginBottom: '48px' }}>
        {PRIVACY_CHAPTERS.map((chapter) => (
          <article
            key={chapter.number}
            style={{
              padding: '30px 34px',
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
                fontSize: '2.1rem',
                lineHeight: 1,
                color: 'var(--accent-warm)',
              }}
            >
              {chapter.number}
            </div>
            <div>
              <h2 style={{ margin: '0 0 10px', fontSize: '1.26rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                {chapter.title}
              </h2>
              <p style={{ margin: '0 0 16px', fontSize: '0.95rem', lineHeight: 1.72, color: 'var(--text-secondary)' }}>
                {chapter.body}
              </p>
              <ul style={{ margin: 0, paddingLeft: '18px', display: 'grid', gap: '8px', color: 'var(--text-primary)', fontSize: '0.9rem', lineHeight: 1.55 }}>
                {chapter.points.map((pt) => (
                  <li key={pt}>{pt}</li>
                ))}
              </ul>
            </div>
          </article>
        ))}
      </div>

      {/* Action Banner */}
      <div
        style={{
          padding: '28px 34px',
          borderRadius: '24px',
          background: 'var(--bg-tertiary)',
          border: '1px solid var(--border-default)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '20px',
          flexWrap: 'wrap',
        }}
      >
        <div>
          <h3 style={{ margin: '0 0 4px', fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>
            Exercez vos droits dès maintenant
          </h3>
          <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
            Ajustez vos consentements, activez le Mode Discret ou téléchargez votre archive personnelle.
          </p>
        </div>
        <Link
          href="/security"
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
          Ouvrir le Centre de Confidentialité &rarr;
        </Link>
      </div>
    </div>
  )
}
