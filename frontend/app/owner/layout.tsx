import type { ReactNode } from 'react'
import { OwnerRestaurantProvider } from './OwnerRestaurantProvider'

export default function OwnerLayout({ children }: { children: ReactNode }) {
  return <OwnerRestaurantProvider>{children}</OwnerRestaurantProvider>
}
