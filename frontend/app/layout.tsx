import type { Metadata } from 'next'
import { Geist } from 'next/font/google'
import type { ReactNode } from 'react'
import './ui/tokens.css'
import './ui/ui.css'
import './ui/input.css'
import './ui/panel.css'
import './auth.css'

const geist = Geist({
  subsets: ['latin'],
  variable: '--font-geist',
})

export const metadata: Metadata = {
  title: 'Replate',
  description: 'Replate frontend',
}

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="id" className={geist.variable}>
      <body>{children}</body>
    </html>
  )
}
