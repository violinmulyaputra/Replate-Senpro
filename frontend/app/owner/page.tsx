export const metadata = { title: 'Beranda Restoran · Replate', description: 'Beranda Restoran di Replate.' }

import RoleHome from '../RoleHome'
import './dashboard.css'

export default function OwnerHome() {
  return <RoleHome role="RestaurantOwner" />
}
