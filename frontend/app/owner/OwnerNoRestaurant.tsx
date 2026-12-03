import Link from 'next/link'
import Icon, { type IconName } from '../ui/Icon'
import OwnerState from './OwnerState'

/** "Buat profil restoran terlebih dahulu", shown on owner pages when the owner has no restaurant yet. */
export default function OwnerNoRestaurant({
  text = 'Lengkapi nama, lokasi, dan jadwal restoran melalui Pengaturan.',
  icon = 'store',
}: { text?: string; icon?: IconName }) {
  return <OwnerState id="owner-no-restaurant-title" icon={icon} title="Buat profil restoran terlebih dahulu" text={text}
    action={<Link className="rp-pill" href="/owner/settings/">Ke Pengaturan<Icon name="arrow-right" size={16} /></Link>} />
}
