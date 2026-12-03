import Image from 'next/image'
import Link from 'next/link'
import { Manrope } from 'next/font/google'
import type { ReactNode } from 'react'
import Icon from '../ui/Icon'
import './auth-layout.css'

const manrope = Manrope({ subsets: ['latin'], variable: '--font-manrope' })

type AuthLayoutProps = { register: boolean; children: ReactNode }

function Mark({ size }: { size: number }): React.JSX.Element {
  return (
    <Link href="/" className="auth-mark" aria-label="Replate, ke beranda">
      <Image src="/landing/replate-mark.png" alt="" width={594} height={538}
        style={{ width: size, height: 'auto' }} unoptimized preload />
    </Link>
  )
}

// Layout bersama untuk masuk, daftar, lupa kata sandi, dan reset.
// Desktop: kolasi foto + tagline di kiri, form di kanan dengan garis pemisah.
// Mobile: hanya logo di tengah atas lalu form.
export default function AuthLayout({ register, children }: AuthLayoutProps) {
  return (
    <div className={`auth-layout ${manrope.variable}${register ? ' auth-register' : ''}`}>
      <aside className="auth-visual">
        <Mark size={56} />
        <div className="auth-collage" aria-hidden="true">
          <div className="auth-shot auth-shot--main">
            <Image src="/landing/hero.jpg" alt="" fill sizes="320px" unoptimized />
          </div>
          <div className="auth-shot auth-shot--side">
            <Image src="/landing/pastry.jpg" alt="" fill sizes="220px" unoptimized />
          </div>
          <div className="auth-shot auth-shot--round">
            <Image src="/landing/rice-bowl.jpg" alt="" fill sizes="180px" unoptimized />
          </div>
          <span className="auth-chip auth-chip--time"><Icon name="clock" size={16} />Ambil 18.00–20.00</span>
          <span className="auth-chip auth-chip--icon"><Icon name="bag" size={20} /></span>
        </div>
        <p className="auth-tagline">Makanan restoran, <span>harga lebih hemat</span></p>
      </aside>
      <div className="auth-column">
        <header className="auth-header"><Mark size={48} /></header>
        <main className="auth-content">{children}</main>
      </div>
    </div>
  )
}
