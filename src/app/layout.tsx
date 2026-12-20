import type { Metadata, Viewport } from "next"
import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google"

import { AppProviders } from "@/providers/app-providers"

import "./globals.css"

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" })
const spaceGrotesk = Space_Grotesk({ subsets: ["latin"], variable: "--font-space-grotesk", display: "swap" })
const jetbrainsMono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", display: "swap" })

export const metadata: Metadata = {
  title: "RetroAvia OS — Command Center",
  description: "Sistema operativo privato per gestire produzione, magazzino, finanze e crescita virale RetroAvia.",
  robots: { index: false, follow: false },
}

export const viewport: Viewport = {
  themeColor: "#080606",
  width: "device-width",
  initialScale: 1,
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="it" suppressHydrationWarning className={`${inter.variable} ${spaceGrotesk.variable} ${jetbrainsMono.variable}`}>
      <body>
        <div className="ra-backdrop" aria-hidden="true" />
        <div className="relative z-10 min-h-dvh">
          <AppProviders>{children}</AppProviders>
        </div>
      </body>
    </html>
  )
}
