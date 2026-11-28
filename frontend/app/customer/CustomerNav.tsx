'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import { clearSession, readSession, type Session } from '../../lib/session'
import Icon from '../ui/Icon'
import Wordmark from '../ui/Wordmark'
import '../ui/customer-nav.css'

const links = [
  ['home', '/customer/', 'home', 'Beranda'],
  ['orders', '/customer/orders/', 'receipt', 'Pesanan'],
  ['cart', '/customer/cart/', 'bag', 'Keranjang'],
] as const
export default function CustomerNav({ cartCount, active = 'home' }: { cartCount: number; active?: 'home' | 'cart' | 'orders' }) {
  const router = useRouter()
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [profile, setProfile] = useState<Session | null>(null)
  const initials = profile?.name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()
  return <>
    <div className="rp-customer-bar"><Wordmark/><small>Ambil sendiri</small>
      <nav className="rp-customer-nav" aria-label="Navigasi customer">
        {links.map(([key, href, icon, label]) => <Link key={key} href={href} aria-current={key === active ? 'page' : undefined}>
          <span><Icon name={icon}/>{key === 'cart' && cartCount > 0 && <b aria-label={cartCount + ' porsi'}>{cartCount}</b>}</span>{label}
        </Link>)}
        <button type="button" ref={trigger} aria-haspopup="dialog" onClick={() => { setProfile(readSession()); dialog.current?.showModal() }}><Icon name="user"/>Profil</button>
      </nav>
    </div>
    <dialog className="rp-account" ref={dialog} aria-label="Profil akun" onClose={() => trigger.current?.focus()}>
      <div className="rp-account__identity"><b>{initials || <Icon name="user"/>}</b><div><strong>{profile?.name || 'Profil'}</strong><small title={profile?.email}>{profile?.email}</small></div></div>
      <div className="rp-account__actions"><button className="rp-btn rp-btn--primary" onClick={() => { clearSession(); router.replace('/login/') }}>Keluar</button><button autoFocus className="rp-btn rp-btn--secondary" onClick={() => dialog.current?.close()}>Tutup</button></div>
    </dialog>
  </>
}
