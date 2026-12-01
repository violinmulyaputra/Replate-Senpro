'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useRef, useState, type ReactNode } from 'react'
import { clearSession, readSession } from '../../../lib/session'
import { ownerRestaurantKey, useOwnerRestaurant } from '../OwnerRestaurantProvider'
import Icon from '../../ui/Icon'
import LandingLogo from '../../ui/LandingLogo'
import '../../ui/owner-shell.css'

const links = [
  ['dashboard', '/owner/', 'grid', 'Dashboard'],
  ['menu', '/owner/menu/', 'utensils', 'Menu & produksi'],
  ['listing', '/owner/listings/', 'box', 'Listing surplus'],
  ['orders', '/owner/orders/', 'receipt', 'Pesanan'],
  ['production', '/owner/production/', 'history', 'Histori produksi'],
  ['settings', '/owner/settings/', 'settings', 'Pengaturan'],
] as const
export default function MenuShell({ restaurant, location, active = 'menu', children }: {
  restaurant?: string; location?: string; active?: typeof links[number][0]; children: ReactNode
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  const { restaurant: profile, loading } = useOwnerRestaurant()
  const name = profile?.name || restaurant || (loading ? 'Memuat restoran...' : 'Belum ada restoran')
  const address = profile?.address || location
  const section = links.find(([key]) => key === active)?.[3]
  function close() { setOpen(false); toggle.current?.focus() }
  return <div className="menu-layout owner-shell" onKeyDown={event => { if (event.key === 'Escape' && open) close() }}>
    <header className="owner-shell__bar"><Link href="/owner/" aria-label="Replate, ke dashboard"><LandingLogo height={28}/></Link>
      <button type="button" ref={toggle} aria-expanded={open} aria-controls="owner-sidebar" onClick={() => setOpen(!open)}><Icon name="menu" size={18}/>Menu</button>
    </header>
    <aside className="owner-sidebar" id="owner-sidebar" data-open={open}>
      <Link className="owner-sidebar__logo" href="/owner/" aria-label="Replate, ke dashboard"><LandingLogo height={30}/></Link>
      <nav aria-label="Navigasi pemilik restoran">{links.map(([key, href, icon, label]) => <div key={key}>
        {key === 'settings' && <span className="owner-sidebar__locked" aria-disabled="true"><Icon name="chart" size={18}/>Insight AI<small>Segera hadir</small></span>}
        <Link href={href} aria-current={active === key ? 'page' : undefined} onClick={() => setOpen(false)}><Icon name={icon} size={18}/>{label}</Link>
      </div>)}</nav>
      <button type="button" className="owner-sidebar__close" onClick={close}><Icon name="x" size={18}/>Tutup menu</button>
      <div className="owner-sidebar__bottom"><div className="owner-sidebar__store"><small>Restoran</small><strong>{name}</strong><small>{address || (!profile && !restaurant && !loading ? 'Lengkapi profil di Pengaturan' : '')}</small></div>
      <button type="button" onClick={() => { const session = readSession(); if (session) sessionStorage.removeItem(ownerRestaurantKey(session.userId)); clearSession(); router.push('/login/') }}><Icon name="logout" size={18}/>Keluar</button></div>
    </aside>
    <div className="owner-shell__context"><strong>{name}</strong><small>{section}</small></div>
    <main className="menu-main">{children}</main>
  </div>
}
