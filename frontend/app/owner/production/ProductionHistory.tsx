'use client'
import { calendarDay } from '../../../lib/format'

import Link from 'next/link'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { ownerRequest, ownerToken, type Menu, type Production } from '../../../lib/menu-api'
import Field from '../../ui/Field'
import Select from '../../ui/Select'
import Icon from '../../ui/Icon'
import StateBlock from '../../ui/StateBlock'
import MenuShell from '../menu/MenuShell'
import OwnerNoRestaurant from '../OwnerNoRestaurant'
import OwnerPageHeader from '../OwnerPageHeader'
import OwnerStats from '../OwnerStats'
import { useOwnerRestaurant } from '../OwnerRestaurantProvider'
import OwnerState from '../OwnerState'


const DAYS_PER_PAGE = 7
const number = (value: number) => value.toLocaleString('id-ID')
const rangeError = 'Tanggal awal tidak boleh melewati tanggal akhir.'
const menuUrl = '/owner/menu/'
const subscribeNoop = () => () => {}
const serverToken = () => null

export default function ProductionHistory() {
  const { restaurant, status, refresh } = useOwnerRestaurant()
  const restaurantError = status === 'error'
  // Read the session after hydration: the server snapshot is null, so the first client render matches the static HTML.
  const token = useSyncExternalStore(subscribeNoop, ownerToken, serverToken)
  const hydrated = useSyncExternalStore(subscribeNoop, () => true, () => false)
  const signedOut = hydrated && !token
  const profile = status === 'ready' ? { restaurants: restaurant ? [restaurant] : [] } : undefined
  const [menuId, setMenuId] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [historyRetry, setHistoryRetry] = useState(0)
  const [days, setDays] = useState(DAYS_PER_PAGE)
  const [result, setResult] = useState<{ key: string; menus: Menu[]; records: Production[]; error?: boolean }>()

  const restaurantId = restaurant?.restaurantId
  const invalid = Boolean(from && to && from > to)
  const params = new URLSearchParams()
  if (menuId) params.set('menuId', menuId)
  if (from) params.set('from', from)
  if (to) params.set('to', to)
  const query = params.toString()
  const key = `${restaurantId}:${query}:${historyRetry}`

  useEffect(() => {
    if (status !== 'ready' || !token || !restaurantId || invalid) return
    const controller = new AbortController()
    const { signal } = controller
    const base = `/api/owner/restaurants/${restaurantId}`
    async function load() {
      try {
        const [menus, records] = await Promise.all([
          ownerRequest<Menu[]>(`${base}/menus`, token!, { signal }),
          ownerRequest<Production[]>(`${base}/production/history?${query}`, token!, { signal }),
        ])
        if (!signal.aborted) setResult({ key, menus, records })
      } catch {
        if (!signal.aborted) setResult({ key, menus: [], records: [], error: true })
      }
    }
    void load()
    return () => controller.abort()
  }, [token, restaurantId, invalid, query, key, status])

  const current = result?.key === key ? result : undefined
  const menus = result?.key.startsWith(`${restaurantId}:`) ? result.menus : []
  const records = current?.records ?? []
  const error = restaurantError || current?.error
  const loading = !signedOut && !error && (!profile || Boolean(restaurant && !invalid && !current))
  const noRestaurant = Boolean(profile && !restaurant)
  const filtered = Boolean(query)
  const showFilters = Boolean(restaurant && !error && (invalid || filtered || result?.records.length || (profile && profile.restaurants.length > 1)))
  const totals = records.reduce((sum, row) => ({
    produced: sum.produced + row.producedQuantity,
    sold: sum.sold + row.soldQuantity,
    surplus: sum.surplus + row.surplusQuantity,
  }), { produced: 0, sold: 0, surplus: 0 })

  const groups = records.reduce<{ date: string; rows: Production[] }[]>((list, row) => {
    const last = list[list.length - 1]
    return last?.date === row.productionDate ? [...list.slice(0, -1), { ...last, rows: [...last.rows, row] }] : [...list, { date: row.productionDate, rows: [row] }]
  }, [])
  const shown = groups.slice(0, days)
  const scale = Math.max(1, ...records.map(row => row.producedQuantity))

  return (
    <MenuShell restaurant={restaurant?.name ?? ''} location={restaurant?.address} active="production">
      <div className="op-page production-history">
        <OwnerPageHeader title="Riwayat produksi" action={current && !current.error && !invalid ? <Link className="rp-btn rp-btn--primary" href={menuUrl}><Icon name="plus" /> Catat produksi</Link> : undefined} />
        {current && !current.error && !invalid && records.length > 0 && <section className="production-summary"><h2>Ringkasan periode</h2><OwnerStats size="md" stats={[
          { label: 'Diproduksi', value: totals.produced, unit: 'porsi' },
          { label: 'Terjual reguler', value: totals.sold, unit: 'porsi' },
          { label: 'Surplus', value: totals.surplus, unit: 'porsi', accent: true },
          { label: 'Catatan', value: records.length, unit: `dari ${groups.length} hari` },
        ]} /></section>}

        {signedOut && <OwnerState icon="user" title="Masuk sebagai pemilik restoran"
          action={<Link className="rp-pill" href="/login/">Masuk<Icon name="arrow-right" size={16} /></Link>} />}
        {noRestaurant && <OwnerNoRestaurant />}

        {showFilters && <section className="production-filters" aria-labelledby="production-filters-title">
          <h2 id="production-filters-title" className="sr-only">Filter catatan</h2>
          <Select label="Menu" value={menuId} onChange={value => { setMenuId(value); setDays(DAYS_PER_PAGE) }} options={[{ value: '', label: 'Semua menu' }, ...menus.map(menu => ({ value: String(menu.menuId), label: menu.name }))]} />
          <div className="production-dates">
            <Field label="Dari tanggal" type="date" value={from} max={to || undefined} onChange={(event) => { setFrom(event.target.value); setDays(DAYS_PER_PAGE) }} />
            <Field label="Sampai tanggal" type="date" value={to} min={from || undefined} error={invalid ? rangeError : undefined} onChange={(event) => { setTo(event.target.value); setDays(DAYS_PER_PAGE) }} />
          </div>
          <button className="rp-btn rp-btn--ghost" type="button" disabled={!filtered} onClick={() => { setMenuId(''); setFrom(''); setTo(''); setDays(DAYS_PER_PAGE) }}>
            Reset filter
          </button>
        </section>}

        {loading && <StateBlock variant="loading" title="Memuat catatan produksi..." />}
        {error && <>
          <OwnerState tone="error" title="Riwayat produksi belum dapat dimuat" text="Periksa koneksi internet, lalu coba lagi."
            action={<button className="rp-pill" type="button" onClick={() => {
              if (restaurantError) {
                void refresh()
              } else setHistoryRetry((value) => value + 1)
            }}><Icon name="refresh" size={16} />Muat ulang</button>} />
        </>}
        {invalid && !error && <>
          <StateBlock variant="error" title={rangeError} />
          <p className="production-note">Perbaiki rentang tanggal untuk menampilkan ringkasan dan catatan.</p>
        </>}
        {current && !current.error && !invalid && (records.length ? (
          <>
            <div className="production-heading"><h2>Catatan harian</h2><span>Terbaru dulu</span></div>
            <div className="production-days">{shown.map(group => {
              const day = group.rows.reduce((sum, row) => ({ produced: sum.produced + row.producedQuantity, surplus: sum.surplus + row.surplusQuantity }), { produced: 0, surplus: 0 })
              return <section className="op-card production-day" key={group.date} aria-label={calendarDay(group.date)}>
                <header><time dateTime={group.date}>{calendarDay(group.date)}</time><span className="op-meta">{number(day.produced)} diproduksi · {number(day.surplus)} surplus</span></header>
                <div className="production-table" role="table">
                  <div className="production-table__head" role="row"><span role="columnheader">Menu</span><span role="columnheader">Diproduksi</span><span role="columnheader">Terjual</span><span role="columnheader">Surplus</span></div>
                  {group.rows.map(row => <div className="production-table__row" role="row" key={row.productionRecordId}>
                    <span role="cell" className="production-table__menu"><strong>{menus.find((menu) => menu.menuId === row.menuId)?.name ?? `Menu #${row.menuId}`}</strong>
                      <span className="production-bar" aria-hidden="true"><i className="is-sold" style={{ width: `${(row.soldQuantity / scale) * 100}%` }} /><i className="is-surplus" style={{ width: `${(row.surplusQuantity / scale) * 100}%` }} /></span></span>
                    <span role="cell" data-label="Diproduksi">{number(row.producedQuantity)}</span>
                    <span role="cell" data-label="Terjual">{number(row.soldQuantity)}</span>
                    <span role="cell" data-label="Surplus" className={row.surplusQuantity ? 'is-surplus' : undefined}>{number(row.surplusQuantity)}</span>
                  </div>)}
                </div>
              </section>
            })}</div>
            {groups.length > days && <button className="rp-btn rp-btn--secondary production-more" type="button" onClick={() => setDays(value => value + DAYS_PER_PAGE)}>
              Tampilkan {Math.min(DAYS_PER_PAGE, groups.length - days)} hari sebelumnya
            </button>}
          </>
        ) : (
          <OwnerState id="production-empty-title" icon="history" title="Belum ada catatan produksi"
            text="Ubah filter atau catat produksi melalui halaman Menu & produksi."
            action={<Link className="rp-pill" href={menuUrl}>Catat produksi<Icon name="arrow-right" size={16} /></Link>} />
        ))}
      </div>
    </MenuShell>
  )
}
