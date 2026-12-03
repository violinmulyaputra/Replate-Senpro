import { useEffect, useState } from 'react'
import { ownerRequest, type Restaurant } from '../../lib/menu-api'
import { recommendationDates, watchWibDay, wibToday } from '../../lib/owner-recommendation-date'

type Recommendation = {
  predictedDemand: number
  recommendedQuantity: number
  insight: string
  modelVersion: string
  generatedAt: string
}

type Result = {
  targetDate: string
  menus: { menuId: number; menuName: string; recommendation: Recommendation | null }[]
}
type Load<T> = { key: string; data: T } | { key: string; error: string }

const timeZone = 'Asia/Jakarta'
const dateLabel = new Intl.DateTimeFormat('id-ID', { timeZone: 'UTC', dateStyle: 'long' })
const generatedLabel = new Intl.DateTimeFormat('id-ID', { timeZone, dateStyle: 'medium', timeStyle: 'short' })
const portions = new Intl.NumberFormat('id-ID')

function useOwnerLoad<T>(path: string, token: string, retry: number) {
  const key = JSON.stringify([path, token, retry])
  const [result, setResult] = useState<Load<T> | null>(null)
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    void ownerRequest<T>(path, token, { signal: controller.signal }).then(
      data => { if (!controller.signal.aborted) setResult({ key, data }) },
      () => { if (!controller.signal.aborted) setResult({ key, error: 'Gagal memuat data. Periksa koneksi atau masuk kembali.' }) },
    )
    return () => controller.abort()
  }, [key, path, token])
  return result?.key === key ? result : null
}

export default function OwnerRecommendations({ token }: { token: string }) {
  const [selection, setSelection] = useState({ restaurantId: '', date: '' })
  const [retry, setRetry] = useState(0)
  const [today, setToday] = useState(wibToday)
  useEffect(() => watchWibDay(setToday), [])
  const { date, historical } = recommendationDates(today, selection.date)
  const restaurants = useOwnerLoad<Restaurant[]>('/api/owner/restaurants', token, retry)
  const options = restaurants && 'data' in restaurants ? restaurants.data : []
  const selectedRestaurant = options.find(option => String(option.restaurantId) === selection.restaurantId) ?? options[0]
  const restaurantId = String(selectedRestaurant?.restaurantId ?? '')
  const path = restaurantId
    ? `/api/owner/restaurants/${restaurantId}/production-recommendations?${new URLSearchParams({ date })}`
    : ''
  const result = useOwnerLoad<Result>(path, token, retry)
  const error = restaurants && 'error' in restaurants ? restaurants.error : result && 'error' in result ? result.error : ''
  const data = result && 'data' in result ? result.data : null

  return (
    <section className="owner-recommendations" id="production-recommendations" aria-labelledby="recommendation-heading">
      <h2 id="recommendation-heading">Rekomendasi Produksi AI</h2>
      <p>Gunakan perkiraan ini sebagai pertimbangan saat menentukan jumlah produksi.</p>
      {options.length > 0 && <div className="owner-recommendation-filters">
        <label>Restoran
          <select value={restaurantId} onChange={event => setSelection(current => ({ ...current, restaurantId: event.target.value }))}>
            {options.map(item => <option key={item.restaurantId} value={item.restaurantId}>{item.name}</option>)}
          </select>
        </label>
        <label>Tanggal target
          <input type="date" value={date} min="0001-01-01" max="9999-12-31"
            onChange={event => setSelection(current => ({ ...current, date: event.target.value }))} />
        </label>
      </div>}
      {error ? <div role="alert"><p>{error}</p><button type="button" onClick={() => setRetry(value => value + 1)}>Coba Lagi</button></div>
        : !restaurants || (options.length > 0 && !data) ? <p role="status">Memuat rekomendasi produksi...</p>
          : !options.length ? <p role="status">Buat profil restoran untuk melihat rekomendasi.</p>
            : !data?.menus.length ? <p role="status">Belum ada menu aktif untuk restoran ini.</p>
              : <>
                <p>Tanggal target: <time dateTime={data.targetDate}>{dateLabel.format(new Date(data.targetDate))}</time></p>
                {historical && <p role="status"><strong>Arsip.</strong> Tanggal target sudah berlalu. Gunakan tanggal terbaru untuk rencana produksi.</p>}
                {!data.menus.some(menu => menu.recommendation) && <p role="status">Belum ada rekomendasi untuk tanggal ini.</p>}
                <ul>{data.menus.map(({ menuId, menuName, recommendation }) => <li key={menuId}>
                  <h3>{menuName}</h3>
                  {recommendation ? <>
                    <p><strong>{portions.format(recommendation.recommendedQuantity)} porsi disarankan</strong></p>
                    <p>Perkiraan permintaan: {portions.format(recommendation.predictedDemand)} porsi</p>
                    <p>{recommendation.insight}</p>
                    <small>Dibuat <time dateTime={recommendation.generatedAt}>{generatedLabel.format(new Date(recommendation.generatedAt))} WIB</time> · {recommendation.modelVersion}</small>
                  </> : <p>Belum ada rekomendasi. Histori mungkin belum cukup atau rekomendasi belum dibuat.</p>}
                </li>)}</ul>
              </>}
    </section>
  )
}
