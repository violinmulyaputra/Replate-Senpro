'use client'
import { calendarDate, wibTime } from '../../../lib/format'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { mediaUrl, ownerRequest, ownerToken } from '../../../lib/menu-api'
import { recommendationDates, watchWibDay } from '../../../lib/owner-recommendation-date'
import Icon, { type IconName } from '../../ui/Icon'
import Badge from '../../ui/Badge'
import StateBlock from '../../ui/StateBlock'
import MenuShell from '../menu/MenuShell'
import OwnerNoRestaurant from '../OwnerNoRestaurant'
import { useOwnerRestaurant } from '../OwnerRestaurantProvider'
import OwnerState from '../OwnerState'

type Recommendation = {
  predictedDemand: number
  recommendedQuantity: number
  insight: string
  modelVersion: string
  generatedAt: string
}
type InsightItem = {
  menuId: number
  menuName: string
  category: string
  photoUrl: string | null
  recommendation: Recommendation | null
}
type InsightResponse = { targetDate: string; menus: InsightItem[] }

const subscribeNoop = () => () => {}
const serverToken = () => null
const number = (value: number) => Math.round(value).toLocaleString('id-ID')
/** Kategori dari data lama masih berbahasa Inggris; tampilkan dalam bahasa Indonesia. */
const categoryNames: Record<string, string> = { Drinks: 'Minuman', Meals: 'Makanan', Snacks: 'Camilan', Desserts: 'Pencuci mulut' }
const categoryLabel = (value: string) => categoryNames[value] ?? value
function categoryIcon(category: string): IconName {
  const value = category.toLowerCase()
  if (/drink|minum|kopi|coffee/.test(value)) return 'cup'
  if (/bakery|roti|pastry|kue/.test(value)) return 'croissant'
  return 'utensils'
}

export default function InsightDashboard() {
  const { restaurant, status, refresh } = useOwnerRestaurant()
  // Sesi dibaca setelah hidrasi: snapshot server null, jadi render pertama cocok dengan HTML statis.
  const token = useSyncExternalStore(subscribeNoop, ownerToken, serverToken)
  const [date, setDate] = useState('')
  const [today, setToday] = useState('')
  useEffect(() => watchWibDay(setToday), [])
  const targetDate = today ? recommendationDates(today, date).date : ''
  const [retry, setRetry] = useState(0)
  const [result, setResult] = useState<{ key: string; data?: InsightResponse; error?: boolean }>()
  const restaurantId = restaurant?.restaurantId
  const key = `${restaurantId}:${targetDate}:${retry}`

  useEffect(() => {
    if (status !== 'ready' || !token || !restaurantId || !targetDate) return
    const controller = new AbortController()
    const query = `?date=${encodeURIComponent(targetDate)}`
    ownerRequest<InsightResponse>(`/api/owner/restaurants/${restaurantId}/production-recommendations${query}`, token, { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setResult({ key, data }) })
      .catch(() => { if (!controller.signal.aborted) setResult({ key, error: true }) })
    return () => controller.abort()
  }, [status, token, restaurantId, targetDate, key])

  const current = result?.key === key ? result : undefined
  const data = current?.data
  const items = [...(data?.menus ?? [])].sort((a, b) => Number(Boolean(b.recommendation)) - Number(Boolean(a.recommendation)))
  const ready = items.filter((item) => item.recommendation)
  const total = ready.reduce((sum, item) => sum + (item.recommendation?.recommendedQuantity ?? 0), 0)
  const latest = ready.map((item) => item.recommendation!).sort((a, b) => b.generatedAt.localeCompare(a.generatedAt))[0]
  const isDemo = ready.some((item) => /demo/i.test(item.recommendation!.modelVersion))
  const hasRecommendations = ready.length > 0
  const facts = <dl className="ins-facts">
    <div><dt>Menu dengan rekomendasi</dt><dd>{number(ready.length)} dari {number(items.length)}</dd></div>
    <div><dt>Pembaruan terakhir</dt><dd>{latest ? `${wibTime.format(new Date(latest.generatedAt))} WIB` : 'Belum ada'}</dd></div>
  </dl>

  return (
    <MenuShell active="insight" restaurant={restaurant?.name ?? ''} location={restaurant?.address}>
      <div className="op-page ins-page">
        <header className="ins-header">
          <div>
            <h1 className="op-title">Insight AI</h1>
            {restaurant && <p>Rencanakan jumlah produksi dari riwayat produksi dan penjualan.</p>}
          </div>
          {restaurant && status === 'ready' && <div className="ins-date">
            <label htmlFor="insight-date">Tanggal produksi</label>
            <span className="ins-date__control">
              <Icon name="calendar" size={16} />
              <span aria-hidden="true">{targetDate ? calendarDate(targetDate) : 'Pilih tanggal'}</span>
              <input id="insight-date" type="date" value={targetDate} onChange={(event) => setDate(event.target.value)}
                onClick={(event) => { try { event.currentTarget.showPicker() } catch { /* browser lama: biarkan perilaku bawaan */ } }} />
            </span>
          </div>}
        </header>

        {status === 'loading' || (restaurantId && token && !current) ? <StateBlock variant="loading" title="Memuat rekomendasi…" />
          : status === 'error' || current?.error ? (
            <OwnerState tone="error" title="Rekomendasi belum dapat dimuat" text="Periksa koneksi internet, lalu coba lagi." action={
              <button className="rp-pill" type="button" onClick={() => { if (status === 'error') void refresh(); setRetry((value) => value + 1) }}><Icon name="refresh" size={16} />Muat ulang</button>
            } />
          ) : !restaurant ? (
            <OwnerNoRestaurant text="Profil restoran diperlukan sebelum AI bisa membaca riwayat produksi." />
          ) : data && !items.length ? (
            <OwnerState icon="utensils" title="Belum ada menu aktif" text="Aktifkan menu di halaman Menu & produksi agar AI bisa membuat rekomendasi." action={
              <Link className="rp-pill" href="/owner/menu/">Buka menu & produksi<Icon name="arrow-right" size={16} /></Link>
            } />
          ) : data && (
            <>
              {hasRecommendations ? <section className="ins-hero" aria-label="Ringkasan rekomendasi">
                <div className="ins-hero__main">
                  <span>Total produksi disarankan</span>
                  <strong>{number(total)}<small>porsi</small></strong>
                  <p>Total untuk menu yang sudah mendapat rekomendasi.</p>
                </div>
                {facts}
              </section> : <section className="ins-hero ins-hero--empty" aria-label="Ringkasan rekomendasi">
                <div className="ins-hero__main">
                  <span className="ins-hero__icon" aria-hidden="true"><Icon name="chart" size={18} /></span>
                  <h2>Belum ada rekomendasi</h2>
                  <p>Catat produksi dan penjualan beberapa hari lagi agar perkiraan per menu bisa dibuat.</p>
                  <Link className="ins-hero__action" href="/owner/menu/"><Icon name="plus" size={16} />Catat produksi</Link>
                </div>
                {facts}
              </section>}

              <section className="ins-list" aria-labelledby="ins-list-title">
                <div className="ins-list__head">
                  <h2 id="ins-list-title">Rekomendasi per menu</h2>
                  <span>{hasRecommendations ? (isDemo ? 'Data demo' : `${number(items.length)} menu`) : `${number(items.length)} menu`}</span>
                </div>
                {hasRecommendations ? <div className="ins-table" role="table" aria-label="Rekomendasi per menu">
                  <div className="ins-table__head" role="row"><span role="columnheader">Menu</span><span role="columnheader">Perkiraan permintaan</span><span role="columnheader">Saran produksi</span></div>
                  {items.map((item) => <RecommendationRow key={item.menuId} item={item} />)}
                </div> : <ul className="ins-pending">
                  {items.map((item) => <li key={item.menuId}>
                    <span className="ins-pending__thumb">{item.photoUrl ? <Image src={mediaUrl(item.photoUrl)} alt="" fill sizes="46px" unoptimized /> : <Icon name={categoryIcon(item.category ?? '')} size={18} />}</span>
                    <div><strong>{item.menuName}</strong><small>{categoryLabel(item.category ?? '')}</small></div>
                    <Badge tone="neutral" short="Data kurang" className="ins-pending__badge">Data belum cukup</Badge>
                  </li>)}
                </ul>}
              </section>
              <p className="ins-footnote">{!hasRecommendations && <Icon name="info" size={16} />}{hasRecommendations
                ? 'Gunakan perkiraan sebagai acuan. Sesuaikan jumlah produksi dengan stok dan pesanan yang sudah masuk.'
                : 'Rekomendasi dihitung ulang setiap hari pukul 02.00 WIB. Sesuaikan jumlah produksi dengan kondisi dapur dan pesanan.'}</p>
            </>
          )}
      </div>
    </MenuShell>
  )
}

function RecommendationRow({ item }: { item: InsightItem }) {
  const rec = item.recommendation
  return (
    <div className="ins-table__row" role="row">
      <div className="ins-table__menu" role="cell"><strong>{item.menuName}</strong><small>{categoryLabel(item.category ?? '')}</small></div>
      {rec ? <>
        <div className="ins-figure" role="cell"><span>Perkiraan permintaan</span><strong>{number(rec.predictedDemand)} porsi</strong></div>
        <div className="ins-figure ins-figure--plan" role="cell" title={rec.insight || undefined}><span>Saran produksi</span><strong>{number(rec.recommendedQuantity)} porsi</strong></div>
      </> : <div className="ins-table__pending" role="cell"><Badge tone="neutral">Data belum cukup</Badge></div>}
    </div>
  )
}
