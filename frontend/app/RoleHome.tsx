'use client'

import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { clearSession, readSession, type Session } from '../lib/session'
import OwnerDashboard from './owner/dashboard/OwnerDashboard'

export default function RoleHome({ role }: { role: Session['role'] }) {
  const router = useRouter()
  const [session, setSession] = useState<Session | null>(null)

  useEffect(() => {
    const current = readSession()
    if (!current) router.replace('/login/')
    else if (current.role !== role)
      router.replace(current.role === 'Customer' ? '/customer/' : '/owner/')
    else queueMicrotask(() => setSession(current))
  }, [role, router])

  if (role === 'RestaurantOwner') return <OwnerDashboard session={session} />

  return (
    <main className="auth-page">
      <div className="auth-shell">
        <div className="auth-logo">
          <Image
            src="/Replate-logo.png"
            alt="Replate"
            width={50}
            height={50}
            unoptimized
          />
        </div>
        <h1>{session ? `Halo, ${session.name}` : 'Memuat...'}</h1>
        {session && (
          <>
            <p>Akun customer Anda sudah aktif.</p>
            <button
              className="auth-submit"
              onClick={() => {
                clearSession()
                router.push('/login/')
              }}
            >
              Keluar Akun
            </button>
          </>
        )}
      </div>
    </main>
  )
}
