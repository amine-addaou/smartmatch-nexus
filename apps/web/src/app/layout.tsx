import type { Metadata, Viewport } from 'next'
import './globals.css'
import { I18nProvider } from '@/lib/i18n'
import { ThemeProvider } from '@/components/ThemeProvider'
import { Navbar } from '@/components/Navbar'
import { Footer } from '@/components/Footer'
import { PwaRegister } from '@/components/PwaRegister'
import { AmbientBackground } from '@/components/AmbientBackground'

export const metadata: Metadata = {
  title: 'SmartMatch Nexus — Recrutement Intelligent & Autonome',
  description:
    'Plateforme IA de recrutement éthique et souveraine. Matching sémantique explicable, mode Ghost protecteur et synchronisation omnicanale.',
  manifest: '/manifest.json',
  icons: {
    icon: '/brand/smartmatch-nexus-logo.png',
    apple: '/brand/smartmatch-nexus-logo.png',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'SmartMatch Nexus',
  },
}

export const viewport: Viewport = {
  themeColor: '#030303',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="fr" data-theme="dark" suppressHydrationWarning>
      <body className="antialiased">
        <ThemeProvider>
          <I18nProvider>
            <PwaRegister />
            <AmbientBackground />
            <Navbar />
            <main id="main-content" tabIndex={-1} style={{ position: 'relative', zIndex: 1 }}>
              {children}
            </main>
            <Footer />
          </I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
