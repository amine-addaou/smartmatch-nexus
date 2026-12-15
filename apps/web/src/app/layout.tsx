import type { Metadata, Viewport } from 'next'
import './globals.css'
import { I18nProvider } from '@/lib/i18n'
import { ThemeProvider } from '@/components/ThemeProvider'
import { Navbar } from '@/components/Navbar'
import { Footer } from '@/components/Footer'
import { PwaRegister } from '@/components/PwaRegister'
import { AmbientBackground } from '@/components/AmbientBackground'
import { NexusAIChat } from '@/components/NexusAIChat'

export const metadata: Metadata = {
  title: 'SmartMatch Nexus — Recrutement Intelligent & Autonome',
  description:
    'Plateforme intelligente de recrutement transparent et confidentiel. Recherche en temps réel, analyse de CV, mode Discret protecteur et réseau professionnel.',
  authors: [{ name: 'Amine ADDAOU' }],
  creator: 'Amine ADDAOU',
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
            <NexusAIChat mode="candidate_coach" />
          </I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
