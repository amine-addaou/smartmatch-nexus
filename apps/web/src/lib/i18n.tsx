'use client'

// ==============================================================================
// SmartMatch Nexus — Système i18n léger (sans dépendance externe)
// Supporte : fr, en, es, de
// Usage: const { t } = useTranslation()
//        const { locale, setLocale } = useLocale()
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

interface I18nContextValue {
  locale: Locale
  setLocale: (locale: Locale) => void
  t: (key: string, replacements?: Record<string, string>) => string
  messages: Messages
}

const I18nContext = createContext<I18nContextValue | null>(null)

// Resolve dot-notation key from nested object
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

  // Initialize locale from localStorage or browser
  useEffect(() => {
    const stored = localStorage.getItem(LOCALE_STORAGE_KEY) as Locale | null
    if (stored && LOCALES.some(l => l.code === stored)) {
      setLocaleState(stored)
    } else {
      const browserLang = navigator.language?.split('-')[0] as Locale
      const detected = LOCALES.find(l => l.code === browserLang)
      if (detected) setLocaleState(detected.code)
    }
  }, [])

  // Sync lang attribute on document
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale
    }
  }, [locale])

  const setLocale = useCallback((newLocale: Locale) => {
    setLocaleState(newLocale)
    localStorage.setItem(LOCALE_STORAGE_KEY, newLocale)
  }, [])

  const t = useCallback((key: string, replacements?: Record<string, string>): string => {
    let value = resolveKey(messages, key)
    if (value === undefined) {
      // Fallback to frMessages if current language dictionary is missing the key
      value = resolveKey(frMessages, key)
    }
    if (value === undefined) {
      return key
    }
    if (replacements) {
      for (const [placeholder, replacement] of Object.entries(replacements)) {
        value = value.replace(new RegExp(`\\{${placeholder}\\}`, 'g'), replacement)
      }
    }
    return value
  }, [messages])

  return (
    <I18nContext.Provider value={{ locale, setLocale, t, messages }}>
      {children}
    </I18nContext.Provider>
  )
}

export function useTranslation() {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useTranslation must be used within I18nProvider')
  return ctx
}

export function useLocale() {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useLocale must be used within I18nProvider')
  return { locale: ctx.locale, setLocale: ctx.setLocale }
}
