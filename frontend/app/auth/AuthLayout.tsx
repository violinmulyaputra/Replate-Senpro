import Image from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'
import Wordmark from '../ui/Wordmark'

export default function AuthLayout({ register, children }: { register: boolean; children: ReactNode }) {
  return <div className={'auth-layout' + (register ? ' auth-register' : '')}>
    <header className="auth-header">
      <Link href="/" aria-label="Replate, Beranda"><Wordmark /></Link>
      <Link href="/">Kembali ke Beranda</Link>
    </header>
    <main className="auth-content">
      {children}
      <aside className="auth-mission">
        <h2>Makanan baik,<br />lebih sedikit terbuang.</h2>
        <p>Bersama pembeli dan restoran, beri kesempatan baru pada makanan surplus yang masih layak dinikmati.</p>
        <Image src="/menu/veggie.jpg" width={720} height={320} alt="Hidangan sayuran segar" unoptimized />
      </aside>
    </main>
  </div>
}
