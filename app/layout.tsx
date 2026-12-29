import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import './globals.css'

const geistSans = Geist({
  subsets: ['latin'],
  variable: '--font-geist-sans',
})

const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
})

export const metadata: Metadata = {
  title: 'Sttar Deobfuscator — Luraph v14 · v15 · v15.1 · v15.2',
  description:
    'Upload a Luraph-protected Luau script and get the recovered source back. Sttar detects the Luraph generation, runs the matching devirtualizer offline and streams the engine log while it works.',
  applicationName: 'Sttar Deobfuscator',
  keywords: ['Luraph', 'deobfuscator', 'Luau', 'Lua', 'devirtualizer', 'v14', 'v15', 'v15.1', 'v15.2'],
  generator: 'v0.app',
  icons: {
    icon: [{ url: '/icon.svg', type: 'image/svg+xml' }],
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  colorScheme: 'dark',
  themeColor: '#0b0c0d',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} bg-background`}>
      <body className="antialiased">{children}</body>
    </html>
  )
}
