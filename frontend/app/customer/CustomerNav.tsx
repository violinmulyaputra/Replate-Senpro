'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { loginUrl } from '../../lib/return-url.mjs'
import { readSession } from '../../lib/session'
import Icon from '../ui/Icon'
import LandingLogo from '../ui/LandingLogo'
import '../ui/customer-nav.css'

const links = [
  ['home', '/customer/', 'home', 'Beranda'],
  ['orders', '/customer/orders/', 'receipt', 'Pesanan'],
  ['cart', '/customer/cart/', 'bag', 'Keranjang'],
] as const

type CustomerNavProps = { cartCount: number; active?: 'home' | 'cart' | 'orders' | 'profile' }

export default function CustomerNav({ cartCount, active = 'home' }: CustomerNavProps) {
  const router = useRouter()
  const [signedIn, setSignedIn] = useState(true)
  // Read after mount (static export has no session on the server); same async pattern as other customer pages.
  useEffect(() => {
    void (async () => { setSignedIn(readSession()?.role === 'Customer') })()
  }, [])

  return <header className="rp-customer-bar">
    <div className="rp-customer-bar__inner">
      <Link href="/" className="rp-customer-bar__brand" aria-label="Replate — beranda">
        <LandingLogo height={30} />
      </Link>
      <nav className="rp-customer-nav" aria-label="Navigasi customer">
        {links.map(([key, href, icon, label]) => <Link key={key} href={href} aria-current={key === active ? 'page' : undefined}>
          <span><Icon name={icon}/>{key === 'cart' && cartCount > 0 && <b aria-label={cartCount + ' porsi'}>{cartCount}</b>}</span>{label}
        </Link>)}
        {signedIn
          ? <Link href="/customer/profile/" aria-current={active === 'profile' ? 'page' : undefined}><span><Icon name="user"/></span>Profil</Link>
          : <button type="button" className="rp-customer-nav__login"
              onClick={() => router.push(loginUrl(window.location.pathname + window.location.search))}><Icon name="user"/>Masuk</button>}
      </nav>
    </div>
  </header>
}
