'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { publicRequest, type MarketplaceListing } from '../../lib/customer-api'
import { wibTime } from '../../lib/format'
import { mediaUrl } from '../../lib/menu-api'
import { fallbackPhoto } from '../customer/marketplace/listings'
import Icon from './Icon'

const OFFER_LIMIT = 3
const SKELETON_COUNT = 3
const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })
const wibDay = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' })
const wibDateKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' })

type OffersState =
  | { status: 'loading' }
  | { status: 'ready'; items: MarketplaceListing[] }
  | { status: 'empty' }
  | { status: 'error' }

function pickupLabel(start: string, end: string): string {
  const startDate = new Date(start)
  const isToday = wibDateKey.format(startDate) === wibDateKey.format(new Date())
  const day = isToday ? 'Ambil hari ini' : `Ambil ${wibDay.format(startDate)}`
  return `${day}, ${wibTime.format(startDate)}–${wibTime.format(new Date(end))}`
}

function OfferCard({ listing }: { listing: MarketplaceListing }): React.JSX.Element {
  const photo = listing.photos[0] ? mediaUrl(listing.photos[0]) : fallbackPhoto(listing.category)
  const hasDiscount = listing.normalPrice > listing.rescuePrice
  const href = `/customer/listing/?id=${listing.surplusListingId}`
  return (
    <article className="offer-card offer-card--live">
      {photo ? (
        <div className="offer-photo">
          <Image src={photo} alt={listing.menuName} width={840} height={496} unoptimized />
        </div>
      ) : (
        <div className="offer-photo offer-photo--empty" role="img" aria-label={`${listing.menuName}, belum ada foto`}>
          <Icon name="utensils" size={32} />
        </div>
      )}
      <div className="offer-body">
        <span className="offer-category">{listing.restaurant.name}</span>
        <h3>{listing.menuName}</h3>
        <span className="offer-pickup">
          <Icon name="clock" size={16} />
          {pickupLabel(listing.pickupStart, listing.pickupEnd)} · Sisa {listing.availableQuantity}
        </span>
        <div className="offer-price">
          <strong>{rupiah.format(listing.rescuePrice)}</strong>
          {hasDiscount && (
            <s aria-label={`Harga normal ${rupiah.format(listing.normalPrice)}`}>
              {rupiah.format(listing.normalPrice)}
            </s>
          )}
          <Link href={href} className="offer-link" aria-label={`Lihat ${listing.menuName}`}>
            <Icon name="arrow-right" size={18} />
          </Link>
        </div>
      </div>
    </article>
  )
}

function OffersSkeleton(): React.JSX.Element {
  return (
    <div className="offer-grid" aria-hidden="true">
      {Array.from({ length: SKELETON_COUNT }, (_, index) => (
        <div className="offer-card offer-card--skeleton" key={index}>
          <div className="offer-photo" />
          <div className="offer-body">
            <span />
            <span />
            <span />
          </div>
        </div>
      ))}
    </div>
  )
}

// Kosong dan gagal memakai pesan netral yang sama: pengunjung tidak perlu tahu penyebab teknisnya,
// dan kondisi kosong tidak boleh terbaca seolah koneksinya yang bermasalah.
function OffersFallback({ failed, onRetry }: { failed: boolean; onRetry: () => void }): React.JSX.Element {
  return (
    <div className="offers-empty">
      <div className="offers-empty-copy">
        <div className="offers-empty-head">
          <span className="offers-empty-icon" aria-hidden="true">
            <Icon name="clock" />
          </span>
          <div>
            <h3>Belum ada makanan tersedia saat ini</h3>
            <p>Restoran menambah listing sesuai sisa produksi. Cek lagi nanti.</p>
          </div>
        </div>
        <div className="offers-empty-actions">
          <Link className="lp-btn lp-btn--green" href="/customer/">
            Buka marketplace
          </Link>
          {failed && (
            <button type="button" className="offers-empty-link" onClick={onRetry}>
              Muat ulang
            </button>
          )}
          <Link className="offers-empty-link" href="/register/?role=owner">
            Punya restoran? Jual surplusmu
          </Link>
        </div>
      </div>
      <div className="offers-empty-art" aria-hidden="true">
        {['/landing/pastry.jpg', '/landing/rice-bowl.jpg', '/landing/cake.jpg'].map((src) => (
          <Image key={src} src={src} alt="" width={320} height={320} unoptimized />
        ))}
      </div>
    </div>
  )
}

export default function LandingOffers(): React.JSX.Element {
  const [state, setState] = useState<OffersState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    publicRequest<MarketplaceListing[]>(`/api/marketplace/listings?limit=${OFFER_LIMIT}`)
      .then((items) => {
        if (!cancelled) setState(items.length ? { status: 'ready', items } : { status: 'empty' })
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'error' })
      })
    return () => {
      cancelled = true
    }
  }, [attempt])

  const retry = (): void => {
    setState({ status: 'loading' })
    setAttempt((value) => value + 1)
  }

  return (
    <div aria-live="polite" aria-busy={state.status === 'loading'}>
      {state.status === 'loading' && <OffersSkeleton />}
      {state.status === 'ready' && (
        <div className="offer-grid">
          {state.items.map((listing) => (
            <OfferCard key={listing.surplusListingId} listing={listing} />
          ))}
        </div>
      )}
      {(state.status === 'empty' || state.status === 'error') && (
        <OffersFallback failed={state.status === 'error'} onRetry={retry} />
      )}
    </div>
  )
}
