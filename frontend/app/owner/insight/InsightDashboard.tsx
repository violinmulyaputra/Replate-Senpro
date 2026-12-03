'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { mediaUrl, ownerRequest, ownerToken } from '../../../lib/menu-api'
import { recommendationDates, watchWibDay } from '../../../lib/owner-recommendation-date'
import Icon from '../../ui/Icon'
import StateBlock from '../../ui/StateBlock'
import MenuShell from '../menu/MenuShell'
import OwnerNoRestaurant from '../OwnerNoRestaurant'
import { useOwnerRestaurant } from '../OwnerRestaurantProvider'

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
  category?: string
  photoUrl?: string | null
  recommendation: Recommendation | null
}
type InsightResponse = { targetDate: string; menus: InsightItem[] }

const subscribeNoop = () => () => {}
const serverToken = () => null
const number = (value: number) => Math.round(value).toLocaleString('id-ID')
const dayLabel = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const generatedLabel = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })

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
  const items = data?.menus ?? []
  const ready = items.filter((item) => item.recommendation)
  const total = ready.reduce((sum, item) => sum + (item.recommendation?.recommendedQuantity ?? 0), 0)
  const scale = Math.max(1, ...ready.map((item) => item.recommendation!.recommendedQuantity))
  const latest = ready.map((item) => item.recommendation!).sort((a, b) => b.generatedAt.localeCompare(a.generatedAt))[0]

  return (
    <MenuShell active="insight" restaurant={restaurant?.name ?? ''} location={restaurant?.address}>
      <div className="op-page insight-page">
        <header className="op-header">
          <div>
            <h1>Insight AI</h1>
            <p className="op-lead">Rekomendasi jumlah produksi per menu, dihitung dari riwayat produksi dan penjualan restoranmu</p>
          </div>
          <div className="insight-date">
            <label htmlFor="insight-date">Tanggal produksi</label>
            <input id="insight-date" className="rp-input" type="date" value={targetDate}
              onChange={(event) => setDate(event.target.value)} />
          </div>
        </header>

        {status === 'loading' || (restaurantId && token && !current) ? <StateBlock variant="loading" title="Memuat rekomendasi…" />
          : status === 'error' || current?.error ? (
            <StateBlock variant="error" title="Rekomendasi belum dapat dimuat" action={
              <button className="rp-btn rp-btn--primary" type="button" onClick={() => { if (status === 'error') void refresh(); setRetry((value) => value + 1) }}>Coba lagi</button>
            } />
          ) : !restaurant ? (
            <OwnerNoRestaurant text="Profil restoran diperlukan sebelum AI bisa membaca riwayat produksi." />
          ) : data && (
            <>
              <section className="insight-hero" aria-label="Ringkasan rekomendasi">
                <div className="insight-hero__main">
                  <span className="insight-hero__label">Total produksi yang disarankan</span>
                  <strong>{number(total)}<small>porsi</small></strong>
                  <span className="insight-hero__day">{targetDate ? dayLabel.format(new Date(`${targetDate}T00:00:00Z`)) : ''}</span>
                </div>
                <dl className="insight-hero__facts">
                  <div><dt>Menu dengan rekomendasi</dt><dd>{number(ready.length)} dari {number(items.length)}</dd></div>
                  <div><dt>Diperbarui</dt><dd>{latest ? `${generatedLabel.format(new Date(latest.generatedAt))} WIB` : 'Belum ada'}</dd></div>
                  {latest && <div><dt>Model</dt><dd className="insight-mono">{latest.modelVersion}</dd></div>}
                </dl>
                <p className="insight-hero__note"><Icon name="info" size={16} />Rekomendasi, bukan keharusan. Sesuaikan dengan kondisi dapur dan pesanan hari itu</p>
              </section>

              {!items.length ? (
                <StateBlock variant="empty" title="Belum ada menu aktif" text="Aktifkan menu di halaman Menu & produksi agar AI bisa membuat rekomendasi." action={
                  <Link className="rp-btn rp-btn--primary" href="/owner/menu/">Buka menu & produksi</Link>
                } />
              ) : (
                <section className="op-card insight-list" aria-labelledby="insight-list-title">
                  <div className="insight-list__head">
                    <h2 id="insight-list-title">Per menu</h2>
                    <span className="insight-legend"><i className="is-demand" />Perkiraan permintaan<i className="is-plan" />Disarankan diproduksi</span>
                  </div>
                  <ul className="op-row-list">
                    {items.map((item) => <InsightRow key={item.menuId} item={item} scale={scale} />)}
                  </ul>
                </section>
              )}
              <p className="op-meta insight-footnote">AI menghitung ulang setiap hari pukul 02.00 WIB. Menu dengan riwayat kurang dari beberapa hari belum mendapat rekomendasi</p>
            </>
          )}
      </div>
    </MenuShell>
  )
}

function InsightRow({ item, scale }: { item: InsightItem; scale: number }) {
  const rec = item.recommendation
  return (
    <li className="op-row insight-row">
      {item.photoUrl
        ? <Image src={mediaUrl(item.photoUrl)} alt="" width={56} height={56} unoptimized />
        : <span className="insight-row__empty" aria-hidden="true"><Icon name="utensils" size={18} /></span>}
      <div className="insight-row__body">
        <div className="insight-row__title">
          <strong>{item.menuName}</strong>
          {item.category && <span className="op-meta">{item.category}</span>}
        </div>
        {rec ? <>
          <div className="insight-bars" aria-hidden="true">
            <span className="is-demand" style={{ width: `${Math.min(100, (rec.predictedDemand / scale) * 100)}%` }} />
            <span className="is-plan" style={{ width: `${Math.min(100, (rec.recommendedQuantity / scale) * 100)}%` }} />
          </div>
          <p className="insight-row__text">{rec.insight}</p>
        </> : <p className="insight-row__text">Data belum cukup. Catat produksi beberapa hari lagi agar AI bisa memperkirakan permintaan menu ini</p>}
      </div>
      <div className="insight-row__figure">
        {rec ? <>
          <strong>{number(rec.recommendedQuantity)}<small>porsi</small></strong>
          <span className="op-meta">perkiraan {number(rec.predictedDemand)}</span>
        </> : <span className="insight-pending">Data belum cukup</span>}
      </div>
    </li>
  )
}
