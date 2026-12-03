'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { clearSession, readSession } from '../../../lib/session'
import { ownerToken } from '../../../lib/menu-api'
import { ownerRestaurantKey, useOwnerRestaurant } from '../OwnerRestaurantProvider'
import Icon from '../../ui/Icon'
import LandingLogo from '../../ui/LandingLogo'
import '../owner-page.css'
import '../../ui/owner-shell.css'

const links = [
  ['dashboard', '/owner/', 'grid', 'Dashboard'],
  ['menu', '/owner/menu/', 'utensils', 'Menu & produksi'],
  ['listing', '/owner/listings/', 'box', 'Listing surplus'],
  ['orders', '/owner/orders/', 'receipt', 'Pesanan'],
  ['production', '/owner/production/', 'history', 'Riwayat produksi'],
  ['insight', '/owner/insight/', 'chart', 'Insight AI'],
  ['settings', '/owner/settings/', 'settings', 'Pengaturan'],
] as const
type Section = typeof links[number][0]

/* Tab bawah di mobile: tiga halaman yang paling sering dipakai, sisanya di "Lainnya". */
const tabs = [
  ['dashboard', '/owner/', 'grid', 'Dashboard'],
  ['menu', '/owner/menu/', 'utensils', 'Produksi'],
  ['orders', '/owner/orders/', 'receipt', 'Pesanan'],
] as const

const subscribeNoop = () => () => {}
const serverToken = () => null
const serverHydrated = () => false
const clientHydrated = () => true

/** City-like short location: the last comma-separated part of the address. */
const shortPlace = (address?: string) => address?.split(',').map(part => part.trim()).filter(Boolean).pop()

export default function MenuShell({ restaurant, location, active = 'menu', children }: {
  restaurant?: string; location?: string; active?: Section; children: ReactNode
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const more = useRef<HTMLButtonElement>(null)
  const { restaurant: profile, loading } = useOwnerRestaurant()
  // Sesi dibaca setelah hidrasi (static export): render server tidak tahu status login.
  const token = useSyncExternalStore(subscribeNoop, ownerToken, serverToken)
  const hydrated = useSyncExternalStore(subscribeNoop, clientHydrated, serverHydrated)
  const name = profile?.name || restaurant || (loading ? 'Memuat restoran...' : 'Belum ada restoran')
  const address = profile?.address || location
  const initial = name.trim().charAt(0).toUpperCase() || 'R'
  const inMore = !tabs.some(([key]) => key === active)
  function close() { setOpen(false); more.current?.focus() }
  function logout() {
    const session = readSession(); if (session) sessionStorage.removeItem(ownerRestaurantKey(session.userId)); clearSession(); router.push('/login/')
  }

  return <div className="menu-layout owner-shell" onKeyDown={event => { if (event.key === 'Escape' && open) close() }}>
    <header className="owner-shell__bar">
      <Link href="/owner/" aria-label="Replate, ke dashboard"><LandingLogo height={28}/></Link>
      <div className="owner-shell__bar-end">
        <span>Ruang mitra</span>
        <button type="button" className="owner-shell__avatar" aria-label={token ? `Akun ${name}` : 'Buka menu'} aria-expanded={open} aria-controls="owner-sidebar" onClick={() => setOpen(value => !value)}>{token ? initial : <Icon name="user" size={18}/>}</button>
      </div>
    </header>
    <aside className="owner-sidebar" id="owner-sidebar" data-open={open}>
      <div className="owner-sidebar__brand">
        <Link className="owner-sidebar__logo" href="/owner/" aria-label="Replate, ke dashboard"><LandingLogo height={30}/></Link>
        <span>Ruang mitra</span>
      </div>
      <nav aria-label="Navigasi pemilik restoran">{links.map(([key, href, icon, label]) => <div key={key}>
        <Link href={href} aria-current={active === key ? 'page' : undefined} onClick={() => setOpen(false)}><Icon name={icon} size={18}/>{label}</Link>
      </div>)}</nav>
      {token
        ? <AccountMenu name={name} place={shortPlace(address) || (!profile && !restaurant && !loading ? 'Lengkapi profil di Pengaturan' : '')} onLogout={logout}/>
        : hydrated && <div className="owner-account"><Link className="owner-account__login" href="/login/"><Icon name="user" size={18}/>Masuk sebagai pemilik</Link></div>}
    </aside>
    {open && <button type="button" className="owner-shell__scrim" aria-label="Tutup menu" onClick={close} />}
    <main className="menu-main">{children}</main>
    <nav className="owner-tabbar" aria-label="Navigasi cepat">
      {tabs.map(([key, href, icon, label]) => <Link key={key} href={href} aria-current={active === key ? 'page' : undefined}><Icon name={icon} size={20}/>{label}</Link>)}
      <button type="button" ref={more} aria-expanded={open} aria-controls="owner-sidebar" data-active={inMore || undefined} onClick={() => setOpen(value => !value)}><Icon name="more" size={20}/>Lainnya</button>
    </nav>
  </div>
}

/* Akun di bawah sidebar: baris avatar + nama dengan panah atas-bawah; dipencet memunculkan "Keluar" tepat di atasnya. */
function AccountMenu({ name, place, onLogout }: { name: string; place?: string; onLogout: () => void }) {
  const [open, setOpen] = useState(false)
  const initial = name.trim().charAt(0).toUpperCase() || 'R'
  return <div className="owner-account" data-open={open}>
    {open && <button type="button" id="owner-account-logout" className="owner-account__logout" onClick={onLogout}><Icon name="logout" size={18}/>Keluar</button>}
    <button type="button" className="owner-account__trigger" aria-expanded={open} aria-controls="owner-account-logout"
      onClick={() => setOpen(value => !value)} onKeyDown={event => { if (event.key === 'Escape') setOpen(false) }}>
      <span className="owner-account__avatar" aria-hidden="true">{initial}</span>
      <span className="owner-account__text"><strong>{name}</strong>{place && <small>{place}</small>}</span>
      <Icon name="chevrons-up-down" size={16}/>
    </button>
  </div>
}
