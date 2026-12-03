'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { publicRequest, readCart, type MarketplaceListing, type MarketplaceRestaurant } from '../../../lib/customer-api'
import { wibTime, rupiah } from '../../../lib/format'
import { mediaUrl } from '../../../lib/menu-api'
import Icon from '../../ui/Icon'
import BackLink from '../../ui/BackLink'
import StateBlock from '../../ui/StateBlock'
import CustomerNav from '../CustomerNav'
import CustomerState from '../CustomerState'
import OsmMap from '../OsmMap'
import { isMissingListing } from '../listing/listing-availability'

const DEFAULT_PICKUP = 'Datang sesuai jam ambil pada menu, lalu tunjukkan kode pengambilan ke staf restoran.'

type Load = { status: 'loading' } | { status: 'error' } | { status: 'missing' } | { status: 'ready'; restaurant: MarketplaceRestaurant }

export default function RestaurantView() {
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [cartCount, setCartCount] = useState(0)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      setCartCount(readCart().reduce((sum, item) => sum + item.quantity, 0))
      const restaurantId = Number(new URLSearchParams(window.location.search).get('id'))
      if (!Number.isSafeInteger(restaurantId) || restaurantId < 1) { setLoad({ status: 'missing' }); return }
      try {
        const restaurant = await publicRequest<MarketplaceRestaurant>(`/api/marketplace/restaurants/${restaurantId}`)
        if (!cancelled) setLoad({ status: 'ready', restaurant })
      } catch (cause) {
        if (!cancelled) setLoad({ status: isMissingListing(cause) ? 'missing' : 'error' })
      }
    })()
    return () => { cancelled = true }
  }, [attempt])

  return <main className="customer-app restaurant-page">
    <CustomerNav cartCount={cartCount} />
    <div className="cs-page rv-page">
      <BackLink href="/customer/" label="Kembali ke marketplace" short="Kembali" className="rv-back" />
      {load.status === 'loading' ? <StateBlock variant="loading" title="Memuat restoran…" />
        : load.status === 'error' ? <CustomerState tone="error" icon="alert-circle" title="Restoran belum dapat dimuat" text="Periksa koneksi internet, lalu coba lagi."
          action={<button type="button" className="rp-pill" onClick={() => { setLoad({ status: 'loading' }); setAttempt(value => value + 1) }}><Icon name="refresh" size={16} />Muat ulang</button>} />
        : load.status === 'missing' ? <CustomerState icon="store" title="Restoran tidak ditemukan" text="Tautan mungkin salah atau restoran sudah tidak bergabung."
          action={<Link className="rp-pill" href="/customer/">Kembali ke marketplace<Icon name="arrow-right" size={16} /></Link>} />
        : <RestaurantContent restaurant={load.restaurant} />}
    </div>
  </main>
}

function RestaurantContent({ restaurant }: { restaurant: MarketplaceRestaurant }) {
  const hasPoint = restaurant.latitude != null && restaurant.longitude != null
  const mapQuery = hasPoint ? `${restaurant.latitude},${restaurant.longitude}` : restaurant.address
  const mapHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`
  const { listings } = restaurant

  return <>
    <header className={`rv-hero${restaurant.coverUrl ? '' : ' rv-hero--plain'}`}>
      <div className="rv-hero__text">
        <span className="rv-badge">
          {restaurant.logoUrl ? <span className="rv-badge__logo"><Image src={mediaUrl(restaurant.logoUrl)} alt="" fill sizes="20px" unoptimized /></span> : <Icon name="store" size={16} />}
          {restaurant.isOpen ? 'Mitra Replate · Menerima pesanan' : 'Mitra Replate · Sedang tutup'}
        </span>
        <h1>{restaurant.name}</h1>
        {restaurant.description && <p>{restaurant.description}</p>}
        {restaurant.address && <span className="rv-address"><Icon name="pin" size={16} />{restaurant.address}</span>}
      </div>
      {restaurant.coverUrl && <div className="rv-hero__cover">
        <Image src={mediaUrl(restaurant.coverUrl)} alt={`Foto ${restaurant.name}`} fill priority sizes="(max-width: 760px) 100vw, 440px" unoptimized />
      </div>}
    </header>

    <div className="rv-layout">
      <section className="rv-menus" aria-labelledby="rv-menus-title">
        <div className="rv-menus__head"><h2 id="rv-menus-title">Menu surplus tersedia</h2><span>{listings.length} menu</span></div>
        {listings.length === 0
          ? <CustomerState icon="utensils" title="Belum ada menu surplus" text={restaurant.isOpen ? 'Cek lagi nanti, restoran ini menawarkan sisa produksi setiap hari.' : 'Restoran sedang tidak menerima pesanan.'}
            action={<Link className="rp-pill" href="/customer/">Lihat restoran lain<Icon name="arrow-right" size={16} /></Link>} className="rv-empty" />
          : <ul className="rv-grid">{listings.map(listing => <li key={listing.surplusListingId}><MenuCard listing={listing} /></li>)}</ul>}
      </section>

      <aside className="rp-panel rv-location" aria-labelledby="rv-location-title">
        <h2 id="rv-location-title">Lokasi pengambilan</h2>
        {restaurant.address && <span className="rv-location__address"><Icon name="pin" size={16} />{restaurant.address}</span>}
        {hasPoint && <>
          <OsmMap lat={restaurant.latitude!} lon={restaurant.longitude!} label={`Lokasi ${restaurant.name}`} href={mapHref} />
          <small className="osm-map-credit">© OpenStreetMap contributors</small>
        </>}
        {mapQuery && <a className="osm-map-link" href={mapHref} target="_blank" rel="noreferrer"><Icon name="arrow-up-right" size={16} />Buka peta</a>}
        <div className="rv-location__how">
          <h3>Cara mengambil pesanan</h3>
          <p>{restaurant.pickupDirections?.trim() || DEFAULT_PICKUP}</p>
        </div>
      </aside>
    </div>
  </>
}

function MenuCard({ listing }: { listing: MarketplaceListing }) {
  const discounted = listing.normalPrice > listing.rescuePrice
  return <Link className="rv-card" href={`/customer/listing/?id=${listing.surplusListingId}`}>
    <span className="rv-card__photo">
      {listing.photos[0] ? <Image src={mediaUrl(listing.photos[0])} alt="" fill sizes="(max-width: 760px) 96px, 470px" unoptimized /> : <span className="rp-photo-placeholder" role="img" aria-label="Belum ada foto"><Icon name="utensils" size={20} /></span>}
    </span>
    <span className="rv-card__body">
      <strong>{listing.menuName}</strong>
      <span className="rv-card__price"><b>{rupiah(listing.rescuePrice)}</b>{discounted && <del>{rupiah(listing.normalPrice)}</del>}</span>
      <span className="rv-card__time"><Icon name="clock" size={14} />{wibTime.format(new Date(listing.pickupStart))}–{wibTime.format(new Date(listing.pickupEnd))} WIB</span>
      <span className="rv-card__stock">Tersisa {listing.availableQuantity} porsi</span>
    </span>
  </Link>
}
