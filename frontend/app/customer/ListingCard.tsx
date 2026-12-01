import Image from 'next/image'
import Link from 'next/link'
import type { MarketplaceListing } from '../../lib/customer-api'
import { mediaUrl } from '../../lib/menu-api'
import Icon from '../ui/Icon'
import Price from '../ui/Price'
import FavoriteButton from '../ui/FavoriteButton'
import { categories, categoryFor, fallbackPhoto, wibDate, wibTime } from './marketplace/listings'
import './listing-card.css'

type ListingCardProps = {
  listing: MarketplaceListing
  onAdd: (listing: MarketplaceListing) => void
  addingId: number | null
  now: number
}

export default function ListingCard({ listing, onAdd, addingId, now }: ListingCardProps) {
  const { surplusListingId, menuName, restaurant, photos, pickupStart, pickupEnd } = listing
  const start = new Date(pickupStart)
  const end = new Date(pickupEnd)
  const startDate = wibDate.format(start)
  const endDate = wibDate.format(end)
  const pickup = `${startDate === wibDate.format(now) ? 'Hari ini' : startDate}, ${wibTime.format(start)}–${endDate === startDate ? '' : endDate + ', '}${wibTime.format(end)} WIB`
  const photo = photos[0] ? mediaUrl(photos[0]) : fallbackPhoto(listing.category)

  return (
    <article className="rp-listing-card">
      {photo
        ? <div className="rp-listing-card__photo">
          <Image src={photo} alt={menuName} fill unoptimized sizes="(max-width: 760px) 100vw, (max-width: 1100px) 50vw, 640px" />
        </div>
        : <div className="rp-listing-card__photo rp-listing-card__photo--empty" role="img" aria-label={`${menuName}, belum ada foto`}>
          <Icon name="utensils" size={32} />
        </div>}
      <div className="rp-listing-card__body">
        <div className="rp-listing-card__favorite"><p className="rp-listing-card__category">{categories[categoryFor(listing.category)]}</p><FavoriteButton id={surplusListingId} /></div>
        <h3>{menuName}</h3>
        <p>{restaurant.name}</p>
        <Price amount={listing.rescuePrice} original={listing.normalPrice} />
        <p className="rp-listing-card__stock"><Icon name="box" size={16} />Tersisa {listing.availableQuantity} porsi</p>
        <p className="rp-listing-card__pickup"><Icon name="clock" size={16} />{pickup}</p>
        <div className="rp-listing-card__actions">
          <Link href={`/customer/listing/?id=${surplusListingId}`} aria-label={`Lihat detail ${menuName}`}>Lihat detail</Link>
          <button type="button" className="rp-btn rp-btn--primary" disabled={addingId !== null || listing.availableQuantity < 1}
            aria-label={`Tambah ${menuName} ke keranjang`} onClick={() => onAdd(listing)}>
            <Icon name="plus" size={16} />{addingId === surplusListingId ? 'Menambahkan…' : 'Tambah'}
          </button>
        </div>
      </div>
    </article>
  )
}
