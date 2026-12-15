'use client'

// ==============================================================================
// SmartMatch Nexus — Global Multi-Language Engine (FR / EN / ES / DE)
// Translates both t() keys AND all visible application pages instantaneously
// ==============================================================================

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from 'react'
import frMessages from '@/messages/fr.json'
import enMessages from '@/messages/en.json'
import esMessages from '@/messages/es.json'
import deMessages from '@/messages/de.json'

export type Locale = 'fr' | 'en' | 'es' | 'de'

export const LOCALES: { code: Locale; label: string; flag: string }[] = [
  { code: 'fr', label: 'Français', flag: '🇫🇷' },
  { code: 'en', label: 'English', flag: '🇬🇧' },
  { code: 'es', label: 'Español', flag: '🇪🇸' },
  { code: 'de', label: 'Deutsch', flag: '🇩🇪' },
]

const LOCALE_STORAGE_KEY = 'smn_locale'
const DEFAULT_LOCALE: Locale = 'fr'

type Messages = Record<string, any>

const MESSAGES_MAP: Record<Locale, Messages> = {
  fr: frMessages,
  en: enMessages,
  es: esMessages,
  de: deMessages,
}

// Comprehensive phrase dictionary for instant full-app translation across all pages
const PHRASE_DICT: Record<string, { en: string; es: string; de: string }> = {
  // Hero & Homepage
  'Maroc · Europe · Télétravail': { en: 'Morocco · Europe · Remote', es: 'Marruecos · Europa · Remoto', de: 'Marokko · Europa · Remote' },
  'Trouvez la bonne équipe,': { en: 'Find the right team,', es: 'Encuentra el equipo adecuado,', de: 'Finde das richtige Team,' },
  'construisez votre avenir.': { en: 'build your future.', es: 'construye tu futuro.', de: 'gestalte deine Zukunft.' },
  'Une plateforme sobre et exigeante pour explorer des entreprises vérifiées, révéler la force de votre parcours et avancer en toute confidentialité.': {
    en: 'A refined, high-standard platform to explore verified companies, showcase your career strengths, and move forward in complete privacy.',
    es: 'Una plataforma sobria y exigente para explorar empresas verificadas, destacar tu trayectoria y avanzar con total privacidad.',
    de: 'Eine klare, anspruchsvolle Plattform, um geprüfte Unternehmen zu entdecken, deinen Werdegang zu stärken und diskret voranzukommen.',
  },
  'Rechercher': { en: 'Search', es: 'Buscar', de: 'Suchen' },
  'Télétravail': { en: 'Remote', es: 'Remoto', de: 'Remote' },
  'Cybersécurité': { en: 'Cybersecurity', es: 'Ciberseguridad', de: 'Cybersicherheit' },
  'Explorer par univers': { en: 'Explore by track', es: 'Explorar por universo', de: 'Nach Bereich entdecken' },
  'Choisissez votre prochaine': { en: 'Choose your next', es: 'Elige tu próximo', de: 'Wähle dein nächstes' },
  'destination professionnelle.': { en: 'career destination.', es: 'destino profesional.', de: 'Karriereziel.' },
  'Tout explorer →': { en: 'Explore all →', es: 'Explorar todo →', de: 'Alles entdecken →' },
  'Découvrir →': { en: 'Discover →', es: 'Descubrir →', de: 'Entdecken →' },
  'Ingénierie & Produit': { en: 'Engineering & Product', es: 'Ingeniería y Producto', de: 'Engineering & Produkt' },
  'Flexibilité & Liberté': { en: 'Flexibility & Freedom', es: 'Flexibilidad y Libertad', de: 'Flexibilität & Freiheit' },
  'Hybride & Télétravail': { en: 'Hybrid & Remote', es: 'Híbrido y Remoto', de: 'Hybrid & Remote' },
  'Annuaire en direct': { en: 'Live Directory', es: 'Directorio en vivo', de: 'Live-Verzeichnis' },
  'Entreprises qui recrutent': { en: 'Hiring Companies', es: 'Empresas contratando', de: 'Unternehmen, die einstellen' },
  'Diagnostic instantané': { en: 'Instant Diagnostic', es: 'Diagnóstico instantáneo', de: 'Sofort-Analyse' },
  'Sublimez votre CV': { en: 'Elevate your CV', es: 'Perfecciona tu CV', de: 'Optimiere deinen Lebenslauf' },
  'Deux espaces dédiés': { en: 'Two dedicated spaces', es: 'Dos espacios dedicados', de: 'Zwei dedizierte Bereiche' },
  'Conçu pour les talents': { en: 'Built for talent', es: 'Diseñado para el talento', de: 'Für Talente entwickelt' },
  'comme pour les équipes.': { en: 'and hiring teams alike.', es: 'y para los equipos.', de: 'und für Recruiting-Teams.' },
  'Candidats': { en: 'Candidates', es: 'Candidatos', de: 'Kandidaten' },
  'Votre carrière, à votre rythme': { en: 'Your career, at your pace', es: 'Tu carrera, a tu ritmo', de: 'Deine Karriere, in deinem Tempo' },
  'Créer mon espace candidat': { en: 'Create candidate space', es: 'Crear espacio candidato', de: 'Kandidatenkonto erstellen' },
  'Tester mon CV': { en: 'Test my CV', es: 'Probar mi CV', de: 'Lebenslauf testen' },
  'Entreprises vérifiées': { en: 'Verified Companies', es: 'Empresas verificadas', de: 'Geprüfte Unternehmen' },
  'Recrutez avec exigence': { en: 'Hire with high standards', es: 'Contrata con exigencia', de: 'Mit Anspruch rekrutieren' },
  'Ouvrir un espace entreprise': { en: 'Open company space', es: 'Abrir espacio empresa', de: 'Unternehmenskonto öffnen' },
  'Accéder au portail': { en: 'Open portal', es: 'Acceder al portal', de: 'Zum Portal' },
  'Notre manifeste': { en: 'Our manifesto', es: 'Nuestro manifiesto', de: 'Unser Manifest' },
  'Moins de bruit,': { en: 'Less noise,', es: 'Menos ruido,', de: 'Weniger Lärm,' },
  'plus de justesse.': { en: 'more precision.', es: 'más precisión.', de: 'mehr Präzision.' },
  'Centre de Confidentialité': { en: 'Privacy Center', es: 'Centro de Privacidad', de: 'Datenschutzzentrum' },
  'Découvrir notre vision': { en: 'Discover our vision', es: 'Descubrir nuestra visión', de: 'Unsere Vision entdecken' },

  // Navigation & Footer
  'Offres d\'emploi': { en: 'Jobs', es: 'Empleos', de: 'Stellenangebote' },
  'Offres d’emploi': { en: 'Jobs', es: 'Empleos', de: 'Stellenangebote' },
  'Offres d\'emploi en direct': { en: 'Live job offers', es: 'Ofertas de empleo en vivo', de: 'Aktuelle Stellenangebote' },
  'Analyser mon CV': { en: 'Analyze my CV', es: 'Analizar mi CV', de: 'Lebenslauf prüfen' },
  'Analyser mon CV (sans compte)': { en: 'Analyze my CV (no account)', es: 'Analizar mi CV (sin cuenta)', de: 'Lebenslauf prüfen (ohne Konto)' },
  'Entreprises': { en: 'Companies', es: 'Empresas', de: 'Unternehmen' },
  'Candidat': { en: 'Candidate', es: 'Candidato', de: 'Kandidat' },
  'Recruteur': { en: 'Recruiter', es: 'Reclutador', de: 'Recruiter' },
  'Connexion': { en: 'Sign in', es: 'Iniciar sesión', de: 'Anmelden' },
  'Se connecter': { en: 'Sign in', es: 'Iniciar sesión', de: 'Anmelden' },
  'Inscription': { en: 'Sign up', es: 'Registrarse', de: 'Registrieren' },
  'Créer un compte': { en: 'Create account', es: 'Crear cuenta', de: 'Konto erstellen' },
  'Créer un compte gratuit': { en: 'Create free account', es: 'Crear cuenta gratis', de: 'Kostenloses Konto erstellen' },
  'Découvrir': { en: 'Discover', es: 'Descubrir', de: 'Entdecken' },
  'Espaces dédiés': { en: 'Dedicated Spaces', es: 'Espacios dedicados', de: 'Bereiche' },
  'Confiance & Légal': { en: 'Trust & Legal', es: 'Confianza y Legal', de: 'Vertrauen & Rechtliches' },
  'Fonctionnalités': { en: 'Features', es: 'Funcionalidades', de: 'Funktionen' },
  'Espace Candidat': { en: 'Candidate Space', es: 'Espacio Candidato', de: 'Kandidatenbereich' },
  'Espace Recruteur': { en: 'Recruiter Space', es: 'Espacio Reclutador', de: 'Recruiterbereich' },
  'Politique de confidentialité': { en: 'Privacy Policy', es: 'Política de privacidad', de: 'Datenschutzerklärung' },
  'Conditions d\'utilisation': { en: 'Terms of Use', es: 'Términos de uso', de: 'Nutzungsbedingungen' },
  'À propos de SmartMatch Nexus': { en: 'About SmartMatch Nexus', es: 'Acerca de SmartMatch Nexus', de: 'Über SmartMatch Nexus' },
  'Fil': { en: 'Feed', es: 'Inicio', de: 'Feed' },
  'Réseau': { en: 'Network', es: 'Red', de: 'Netzwerk' },
  'Messages': { en: 'Messages', es: 'Mensajes', de: 'Nachrichten' },
  'Offres': { en: 'Jobs', es: 'Empleos', de: 'Jobs' },
  'Mon Espace': { en: 'My Space', es: 'Mi Espacio', de: 'Mein Bereich' },
  'Veille': { en: 'Radar', es: 'Alertas', de: 'Radar' },
  'Paramètres & Compte': { en: 'Account Settings', es: 'Configuración', de: 'Kontoeinstellungen' },
  'Déconnexion': { en: 'Sign out', es: 'Cerrar sesión', de: 'Abmelden' },
  'Assistant Carrière': { en: 'Career Assistant', es: 'Asistente de Carrera', de: 'Karriere-Assistent' },

  // Jobs & Companies & CV Analyzer
  'Actualiser': { en: 'Refresh', es: 'Actualizar', de: 'Aktualisieren' },
  '↻ Actualiser': { en: '↻ Refresh', es: '↻ Actualizar', de: '↻ Aktualisieren' },
  'Toutes': { en: 'All', es: 'Todas', de: 'Alle' },
  'Maroc': { en: 'Morocco', es: 'Marruecos', de: 'Marokko' },
  'Tous les contrats': { en: 'All contracts', es: 'Todos los contratos', de: 'Alle Vertragsarten' },
  'Tous les modes': { en: 'All work modes', es: 'Todas las modalidades', de: 'Alle Arbeitsmodelle' },
  'Toutes les sources': { en: 'All sources', es: 'Todas las fuentes', de: 'Alle Quellen' },
  'Voir détails →': { en: 'View details →', es: 'Ver detalles →', de: 'Details ansehen →' },
  'Postuler sur le site officiel': { en: 'Apply on official site', es: 'Postular en sitio oficial', de: 'Auf offizieller Seite bewerben' },
  'Candidater intelligemment': { en: 'Smart Apply', es: 'Postular inteligentemente', de: 'Intelligent bewerben' },
  'Postuler avec mon profil (de A à Z) →': { en: 'Apply with my profile (A to Z) →', es: 'Postular con mi perfil (A-Z) →', de: 'Mit Profil bewerben (A bis Z) →' },
  'Tester mon CV sur ce poste': { en: 'Test my CV for this role', es: 'Probar mi CV en este puesto', de: 'Lebenslauf für Stelle prüfen' },
  'Enregistrer': { en: 'Save', es: 'Guardar', de: 'Speichern' },
  'Informations personnelles': { en: 'Personal information', es: 'Información personal', de: 'Persönliche Daten' },
  'Comptes liés & Liens': { en: 'Linked accounts & Links', es: 'Cuentas vinculadas', de: 'Verknüpfte Konten' },
  'Sécurité & Mode Discret': { en: 'Security & Discreet Mode', es: 'Seguridad y Modo Discreto', de: 'Sicherheit & Diskret-Modus' },
  'Données & Suppression': { en: 'Data & Deletion', es: 'Datos y Eliminación', de: 'Daten & Löschung' },
  'Paramètres': { en: 'Settings', es: 'Ajustes', de: 'Einstellungen' },
  'Messagerie': { en: 'Messaging', es: 'Mensajería', de: 'Nachrichten' },
  'Mon Réseau': { en: 'My Network', es: 'Mi Red', de: 'Mein Netzwerk' },
  'Fil d’actualité': { en: 'Activity Feed', es: 'Noticias', de: 'Aktivitätsfeed' },
}

const originalTextMap = new WeakMap<Text, string>()

function translateTextNode(node: Text, locale: Locale) {
  const parentTag = node.parentElement?.tagName
  if (parentTag === 'SCRIPT' || parentTag === 'STYLE' || parentTag === 'CODE' || parentTag === 'TEXTAREA') return

  let orig = originalTextMap.get(node)
  if (orig === undefined) {
    orig = node.nodeValue || ''
    originalTextMap.set(node, orig)
  }

  if (locale === 'fr') {
    if (node.nodeValue !== orig) node.nodeValue = orig
    return
  }

  const trimmed = orig.trim()
  if (!trimmed) return

  const exact = PHRASE_DICT[trimmed]
  if (exact) {
    const translated = exact[locale]
    const leading = orig.match(/^\s*/)?.[0] || ''
    const trailing = orig.match(/\s*$/)?.[0] || ''
    const nextVal = `${leading}${translated}${trailing}`
    if (node.nodeValue !== nextVal) node.nodeValue = nextVal
  }
}

function applyGlobalTranslation(locale: Locale) {
  if (typeof document === 'undefined') return
  const roots = [document.getElementById('main-content'), document.querySelector('footer'), document.querySelector('header')].filter(Boolean) as HTMLElement[]
  for (const root of roots) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    let cur = walker.nextNode()
    while (cur) {
      translateTextNode(cur as Text, locale)
      cur = walker.nextNode()
    }
  }
}

interface I18nContextValue {
  locale: Locale
  setLocale: (locale: Locale) => void
  t: (key: string, replacements?: Record<string, string>) => string
  messages: Messages
}

const I18nContext = createContext<I18nContextValue | null>(null)

function resolveKey(obj: Messages, key: string): string | undefined {
  const parts = key.split('.')
  let current: any = obj
  for (const part of parts) {
    if (current == null || typeof current !== 'object') return undefined
    current = current[part]
  }
  return typeof current === 'string' ? current : undefined
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(DEFAULT_LOCALE)
  const messages = MESSAGES_MAP[locale] || frMessages

  useEffect(() => {
    const stored = localStorage.getItem(LOCALE_STORAGE_KEY) as Locale | null
    if (stored && LOCALES.some((l) => l.code === stored)) {
      setLocaleState(stored)
    }
  }, [])

  // Sync html lang attribute AND apply global translation across all pages & route transitions
  useEffect(() => {
    document.documentElement.lang = locale
    applyGlobalTranslation(locale)

    const observer = new MutationObserver(() => {
      applyGlobalTranslation(locale)
    })
    const main = document.getElementById('main-content') || document.body
    observer.observe(main, { childList: true, subtree: true })

    return () => observer.disconnect()
  }, [locale])

  const setLocale = useCallback((newLocale: Locale) => {
    setLocaleState(newLocale)
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, newLocale)
    } catch {
      // Ignore storage errors
    }
  }, [])

  const t = useCallback(
    (key: string, replacements?: Record<string, string>): string => {
      let value = resolveKey(messages, key)
      if (value === undefined && locale !== DEFAULT_LOCALE) {
        value = resolveKey(frMessages, key)
      }
      if (value === undefined) return key

      if (replacements) {
        for (const [k, v] of Object.entries(replacements)) {
          value = value.replace(new RegExp(`\\{${k}\\}`, 'g'), v)
        }
      }
      return value
    },
    [messages, locale]
  )

  return (
    <I18nContext.Provider value={{ locale, setLocale, t, messages }}>
      {children}
    </I18nContext.Provider>
  )
}

export function useTranslation() {
  const ctx = useContext(I18nContext)
  if (!ctx) {
    return {
      t: (key: string) => resolveKey(frMessages, key) || key,
      locale: DEFAULT_LOCALE as Locale,
      messages: frMessages,
    }
  }
  return { t: ctx.t, locale: ctx.locale, messages: ctx.messages }
}

export function useLocale() {
  const ctx = useContext(I18nContext)
  if (!ctx) {
    return {
      locale: DEFAULT_LOCALE as Locale,
      setLocale: () => {},
      locales: LOCALES,
    }
  }
  return { locale: ctx.locale, setLocale: ctx.setLocale, locales: LOCALES }
}
