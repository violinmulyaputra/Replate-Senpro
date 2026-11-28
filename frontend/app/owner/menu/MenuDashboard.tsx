'use client'

import { useEffect, useRef, useState } from 'react'
import { ownerRequest, ownerToken, type Menu, type Production } from '../../../lib/menu-api'
import StateBlock from '../../ui/StateBlock'
import OwnerNoRestaurant from '../OwnerNoRestaurant'
import { useOwnerRestaurant } from '../OwnerRestaurantProvider'

import MenuShell from './MenuShell'
import MenuCatalog, { MenuControls, MenuMetrics } from './MenuCatalog'
import { MenuEmpty, MenuHeading, MenuLoading } from './MenuStates'
import ProductionForm from './ProductionForm'

function today() {
  const parts = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts()
  return ['year', 'month', 'day'].map(key => parts.find(part => part.type === key)?.value).join('-')
}

export default function MenuDashboard() {
  const [token, setToken] = useState<string | null>(null)
  const { restaurant, status: restaurantStatus, refresh: refreshRestaurant } = useOwnerRestaurant()
  const [menus, setMenus] = useState<Menu[]>([])
  const [production, setProduction] = useState<Production[]>([])
  const [date, setDate] = useState(today)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [editing, setEditing] = useState<Menu | null>(null)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const productionTrigger = useRef<HTMLButtonElement>(null)
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (restaurantStatus !== 'ready') return
    let current = true
    const value = ownerToken()
    async function load() {
      await Promise.resolve()
      if (!current) return
      setToken(value)
      setError('')
      setLoading(true)
      try {
        if (!value) return
        const first = restaurant
        if (!first) return
        const [items, records] = await Promise.all([
          ownerRequest<Menu[]>(`/api/owner/restaurants/${first.restaurantId}/menus`, value),
          ownerRequest<Production[]>(`/api/owner/restaurants/${first.restaurantId}/production?date=${date}`, value),
        ])
        if (!current) return
        setMenus(items)
        setProduction(records)
      } catch (cause) {
        if (current) setError(cause instanceof Error ? cause.message : 'Gagal memuat data.')
      } finally {
        if (current) setLoading(false)
      }
    }
    void load()
    return () => { current = false }
  }, [date, refresh, restaurantStatus, restaurant])

  const visible = menus.filter(menu => (!category || menu.category === category) &&
    `${menu.name} ${menu.category}`.toLowerCase().includes(search.toLowerCase()))
  const totals = production.reduce((sum, record) => ({
    produced: sum.produced + record.producedQuantity,
    sold: sum.sold + record.soldQuantity,
    surplus: sum.surplus + record.surplusQuantity,
  }), { produced: 0, sold: 0, surplus: 0 })
  const noRestaurant = !loading && !error && token && !restaurant
  function reload() { if (restaurantStatus === 'error') void refreshRestaurant(); else setRefresh(count => count + 1) }

  return <MenuShell active="menu" restaurant={restaurant?.name ?? ''} location={restaurant?.address}>
    <div className="op-page rp-owner-menu">
      <MenuHeading title={noRestaurant ? 'Buat profil restoran terlebih dahulu' : 'Menu & Produksi'}
        lead={noRestaurant ? 'Siapkan profil restoran, lalu kelola menu dan produksi.' :
          menus.length > 0 && !loading && !error ? 'Catat jumlah produksi harian dan kelola menu restoran.' : undefined}/>
      {message && !error && <StateBlock variant="success" title={message}/>}
      {restaurantStatus === 'loading' || loading && restaurantStatus !== 'error' ? <MenuLoading>Memuat menu dan produksi…</MenuLoading>
        : !token && restaurantStatus !== 'error' ? <MenuEmpty title="Masuk sebagai pemilik restoran" href="/login/" action="Masuk"/>
        : error || restaurantStatus === 'error' ? <>
          <StateBlock variant="error" title="Menu dan produksi belum dapat dimuat." text={error}/>
          <button className="rp-btn rp-btn--primary" onClick={reload}>Coba Lagi</button>
        </>
        : noRestaurant ? <OwnerNoRestaurant/>
        : menus.length === 0 ? <MenuEmpty title="Belum ada menu" text="Tambahkan menu sebelum mulai mencatat produksi harian."
          href="/owner/menu/new/" action="Tambah menu pertama"/>
        : <>
          <div className="op-card op-card--tint rp-menu-summary"><MenuMetrics items={[
            ['Menu aktif', menus.filter(menu => menu.isActive).length, 'menu'],
            ['Diproduksi', totals.produced, 'porsi'],
            ['Terjual reguler', totals.sold, 'porsi'],
            ['Surplus', totals.surplus, 'porsi'],
          ]}/></div>
          <MenuControls date={date} search={search} category={category} categories={[...new Set(menus.map(menu => menu.category))]} disabled={busy}
            onDate={value => { setEditing(null); setMessage(''); setDate(value) }}
            onSearch={setSearch} onCategory={setCategory} onReload={reload}/>
          {editing && token && <ProductionForm key={editing.menuId} menu={editing} date={date} token={token}
            record={production.find(item => item.menuId === editing.menuId)} onBusy={setBusy}
            onClose={() => { setEditing(null); productionTrigger.current?.focus() }} onSaved={() => {
              setEditing(null)
              setMessage('Catatan produksi tersimpan.')
              reload()
            }}/>}
          <MenuCatalog menus={visible} production={production} busy={busy} onRecord={(menu, trigger) => {
            productionTrigger.current = trigger
            setEditing(menu)
            setMessage('')
            requestAnimationFrame(() => document.querySelector<HTMLInputElement>('#production-producedQuantity')?.focus())
          }}/>
        </>}
    </div>
  </MenuShell>
}
