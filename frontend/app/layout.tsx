import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import './ui/tokens.css'
import './ui/ui.css'
import './auth.css'

export const metadata: Metadata = {
  title: 'Replate',
  description: 'Replate frontend',
}

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  )
}
