import Image from 'next/image'
import Link from 'next/link'
import { Manrope } from 'next/font/google'
import type { ReactNode } from 'react'
import Icon from '../ui/Icon'
import LandingLogo from '../ui/LandingLogo'
import './auth-layout.css'

const manrope = Manrope({ subsets: ['latin'], variable: '--font-manrope' })

type AuthLayoutProps = { register: boolean; children: ReactNode }

// Layout bersama untuk masuk, daftar, lupa kata sandi, dan reset: form di kiri, foto produk di kanan.
// Di layar kecil foto disembunyikan supaya form langsung terlihat.
export default function AuthLayout({ register, children }: AuthLayoutProps) {
  return (
    <div className={`auth-layout ${manrope.variable}${register ? ' auth-register' : ''}`}>
      <div className="auth-column">
        <header className="auth-header">
          <Link href="/" aria-label="Replate, ke beranda"><LandingLogo height={32} priority /></Link>
          <Link className="auth-back" href="/"><Icon name="chevron-right" size={16} />Beranda</Link>
        </header>
        <main className="auth-content">{children}</main>
      </div>
      <aside className="auth-visual" aria-label="Tentang Replate">
        <div className="auth-visual-frame">
          <Image src="/landing/hero.jpg" alt="Kotak berisi croissant, roti, dan salad sayuran"
            fill sizes="(max-width: 900px) 0px, 50vw" unoptimized preload />
          <div className="auth-visual-card">
          <span className="auth-visual-icon"><Icon name="bag" size={20} /></span>
          <div>
            <strong>Pickup di restoran, tanpa antar</strong>
            <p>Pesan porsi surplus dari restoran terdekat, lalu ambil sesuai jam pickup</p>
          </div>
          </div>
        </div>
      </aside>
    </div>
  )
}
