import type { Metadata } from 'next'
import { GeistSans } from 'geist/font/sans'
import './globals.css'

export const metadata: Metadata = {
  metadataBase: new URL('https://michaelbobov.com'),
  title: 'Michael Bobov — Product Designer',
  description: 'Selected product design work by Michael Bobov, featuring Versum Health, Inkling, and Spotify Loop.',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={GeistSans.variable}>
      <body>{children}</body>
    </html>
  )
}
