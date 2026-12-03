import { Manrope } from 'next/font/google'
import type { ReactNode } from 'react'
import { OwnerRestaurantProvider } from './OwnerRestaurantProvider'

// Same typeface as landing, /customer and auth so owner screens share one visual language.
const manrope = Manrope({ subsets: ['latin'], variable: '--font-manrope' })

export default function OwnerLayout({ children }: { children: ReactNode }) {
  return <div className={manrope.variable}><OwnerRestaurantProvider>{children}</OwnerRestaurantProvider></div>
}
