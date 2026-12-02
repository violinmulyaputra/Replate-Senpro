import type { ReactNode } from 'react'
export default function PickupCode({ code, children }: { code: string; children?: ReactNode }) {
  return <section className="rp-pickup"><p>Tunjukkan saat mengambil pesanan</p><strong>{code.match(/.{1,4}/g)?.join(' ')}</strong>{children}</section>
}
