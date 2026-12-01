import { Manrope } from 'next/font/google'
import type { ReactNode } from 'react'

// Same typeface as the landing page so customer screens share its visual language.
const manrope = Manrope({ subsets: ['latin'], variable: '--font-manrope' })

export default function CustomerLayout({ children }: Readonly<{ children: ReactNode }>): React.JSX.Element {
  return <div className={manrope.variable}>{children}</div>
}
