import Icon from '../ui/Icon'
import './osm-map.css'

const ZOOM = 16
const TILE = 256
/** Petak di kiri-kanan dan atas-bawah titik; cukup untuk peta selebar ~1000px dan setinggi ~400px. */
const SPAN_X = 2
const SPAN_Y = 1

/** Posisi titik dalam piksel dunia (proyeksi Web Mercator) pada zoom tertentu. */
function worldPixel(lat: number, lon: number, zoom: number) {
  const scale = TILE * 2 ** zoom
  const rad = (lat * Math.PI) / 180
  return {
    x: ((lon + 180) / 360) * scale,
    y: ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * scale,
  }
}

/** Peta statis dari petak OpenStreetMap dengan pin di tengah; tidak butuh API key atau WebGL. */
export default function OsmMap({ lat, lon, label, href, className }: { lat: number; lon: number; label: string; href: string; className?: string }) {
  const point = worldPixel(lat, lon, ZOOM)
  const baseX = Math.floor(point.x / TILE)
  const baseY = Math.floor(point.y / TILE)
  const tiles = Array.from({ length: (SPAN_X * 2 + 1) * (SPAN_Y * 2 + 1) }, (_, index) => {
    const x = baseX - SPAN_X + (index % (SPAN_X * 2 + 1))
    const y = baseY - SPAN_Y + Math.floor(index / (SPAN_X * 2 + 1))
    return { x, y, left: x * TILE - point.x, top: y * TILE - point.y }
  })

  return <a className={`osm-map${className ? ` ${className}` : ''}`} href={href} target="_blank" rel="noreferrer" aria-label={`${label}, buka di peta`}>
    {tiles.map(tile => (
      // eslint-disable-next-line @next/next/no-img-element -- petak peta eksternal, ukuran tetap
      <img key={`${tile.x}-${tile.y}`} src={`https://tile.openstreetmap.org/${ZOOM}/${tile.x}/${tile.y}.png`} alt="" width={TILE} height={TILE}
        loading="lazy" decoding="async" draggable={false} style={{ left: `calc(50% + ${tile.left}px)`, top: `calc(50% + ${tile.top}px)` }} />
    ))}
    <span className="osm-map__pin" aria-hidden="true"><Icon name="pin" size={20} /></span>
  </a>
}
