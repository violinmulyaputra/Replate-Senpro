import Link from 'next/link'
import Icon, { type IconName } from '../ui/Icon'
import './owner-page.css'

/** "Buat profil restoran terlebih dahulu" block shown on owner pages when the owner has no restaurant yet. */
export default function OwnerNoRestaurant({
  text = 'Lengkapi nama, lokasi, dan jadwal restoran melalui Pengaturan.',
  icon = 'receipt',
}: { text?: string; icon?: IconName }) {
  return (
    <section className="op-card op-empty" aria-labelledby="owner-no-restaurant-title">
      <span className="op-empty__icon" aria-hidden="true"><Icon name={icon} /></span>
      <h2 id="owner-no-restaurant-title">Buat profil restoran terlebih dahulu</h2>
      <p>{text}</p>
      <Link className="rp-btn rp-btn--primary rp-btn--block" href="/owner/settings/">Ke Pengaturan</Link>
    </section>
  )
}
