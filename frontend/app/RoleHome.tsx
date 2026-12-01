'use client'

import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { clearSession, readSession, type Session } from '../lib/session'
import OwnerRecommendations from './owner/OwnerRecommendations'
import MenuShell from './owner/menu/MenuShell'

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

  function logout() {
    clearSession()
    router.push('/login/')
  }

  if (role === 'RestaurantOwner') {
    return (
      <MenuShell restaurant="" active="dashboard">
        <header className="menu-header">
          <div>
            <small>Dashboard Owner</small>
            <h1>{session ? `Halo, ${session.name}` : 'Memuat...'}</h1>
          </div>
          {session && <button type="button" className="menu-secondary owner-dashboard-logout" onClick={logout}>Keluar Akun</button>}
        </header>
        {session && <div className="owner-dashboard-content"><OwnerRecommendations token={session.token} /></div>}
      </MenuShell>
    )
  }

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
              onClick={logout}
            >
              Keluar Akun
            </button>
          </>
        )}
      </div>
    </main>
  )
}
