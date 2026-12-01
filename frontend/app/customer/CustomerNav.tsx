'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { loginUrl } from '../../lib/return-url.mjs'
import { clearSession, readSession, type Session } from '../../lib/session'
import Icon from '../ui/Icon'
import LandingLogo from '../ui/LandingLogo'
import '../ui/customer-nav.css'

const links = [
  ['home', '/customer/', 'home', 'Beranda'],
  ['orders', '/customer/orders/', 'receipt', 'Pesanan'],
  ['cart', '/customer/cart/', 'bag', 'Keranjang'],
] as const

type CustomerNavProps = { cartCount: number; active?: 'home' | 'cart' | 'orders' }

export default function CustomerNav({ cartCount, active = 'home' }: CustomerNavProps) {
  const router = useRouter()
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [profile, setProfile] = useState<Session | null>(null)
  const [signedIn, setSignedIn] = useState(true)
  // Read after mount (static export has no session on the server); same async pattern as other customer pages.
  useEffect(() => {
    void (async () => { setSignedIn(readSession()?.role === 'Customer') })()
  }, [])
  const initials = profile?.name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()

  return <>
    <header className="rp-customer-bar">
      <div className="rp-customer-bar__inner">
        <Link href="/" className="rp-customer-bar__brand" aria-label="Replate — beranda">
          <LandingLogo height={30} />
        </Link>
        <nav className="rp-customer-nav" aria-label="Navigasi customer">
          {links.map(([key, href, icon, label]) => <Link key={key} href={href} aria-current={key === active ? 'page' : undefined}>
            <span><Icon name={icon}/>{key === 'cart' && cartCount > 0 && <b aria-label={cartCount + ' porsi'}>{cartCount}</b>}</span>{label}
          </Link>)}
          {signedIn
            ? <button type="button" className="rp-customer-nav__account" ref={trigger} aria-haspopup="dialog"
                onClick={() => { setProfile(readSession()); dialog.current?.showModal() }}><Icon name="user"/>Profil</button>
            : <button type="button" className="rp-customer-nav__account rp-customer-nav__login"
                onClick={() => router.push(loginUrl(window.location.pathname + window.location.search))}><Icon name="user"/>Masuk</button>}
        </nav>
      </div>
    </header>
    <dialog className="rp-account" ref={dialog} aria-label="Profil akun" onClose={() => trigger.current?.focus()}>
      <div className="rp-account__identity"><b>{initials || <Icon name="user"/>}</b><div><strong>{profile?.name || 'Profil'}</strong><small title={profile?.email}>{profile?.email}</small></div></div>
      <div className="rp-account__actions"><button className="rp-btn rp-btn--primary" onClick={() => { clearSession(); router.replace('/login/') }}>Keluar</button><button autoFocus className="rp-btn rp-btn--secondary" onClick={() => dialog.current?.close()}>Tutup</button></div>
    </dialog>
  </>
}
