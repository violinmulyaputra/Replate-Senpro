'use client'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import LandingLogo from './LandingLogo'
import '../landing-header.css'

const LINKS = [
  ['pilihan-makanan', 'Pilihan makanan'],
  ['cara-kerja', 'Cara kerja'],
  ['untuk-restoran', 'Untuk restoran'],
] as const
const HIDE_AFTER = 160
const ACTIVE_OFFSET = 160

function findActiveSection(): string {
  let current = ''
  for (const [id] of LINKS) {
    const top = document.getElementById(id)?.getBoundingClientRect().top ?? Infinity
    if (top <= ACTIVE_OFFSET) current = id
  }
  return current
}

export default function LandingHeader(): React.JSX.Element {
  const [scrolled, setScrolled] = useState(false)
  const [hidden, setHidden] = useState(false)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState('')
  const toggle = useRef<HTMLButtonElement>(null)
  const header = useRef<HTMLElement>(null)

  useEffect(() => {
    let last = window.scrollY
    const update = (): void => {
      const y = window.scrollY
      setScrolled(y > 8)
      setHidden(y > HIDE_AFTER && y > last && !header.current?.matches(':focus-within'))
      setActive(findActiveSection())
      last = y
    }
    window.addEventListener('scroll', update, { passive: true })
    update()
    return () => window.removeEventListener('scroll', update)
  }, [])

  useEffect(() => {
    if (!open) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      setOpen(false)
      toggle.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  const close = (): void => setOpen(false)
  const links = LINKS.map(([id, label]) => (
    <a
      key={id}
      href={`#${id}`}
      aria-current={active === id ? 'location' : undefined}
      onClick={close}
    >
      {label}
    </a>
  ))
  const className = [
    'landing-header',
    scrolled || open ? 'is-scrolled' : '',
    hidden && !open ? 'is-hidden' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <header ref={header} className={className}>
      <div className="landing-header-inner">
        <Link href="/" aria-label="Replate — beranda" className="landing-brand">
          <LandingLogo priority />
        </Link>
        <nav className="desktop-nav" aria-label="Navigasi utama">
          {links}
        </nav>
        <div className="header-actions">
          <Link className="header-login" href="/login/">
            Masuk
          </Link>
          <Link className="lp-btn lp-btn--green header-cta" href="/customer/">
            Cari makanan
          </Link>
        </div>
        <button
          ref={toggle}
          type="button"
          className="menu-toggle"
          aria-expanded={open}
          aria-controls="landing-mobile-menu"
          onClick={() => setOpen(!open)}
        >
          {open ? 'Tutup' : 'Menu'}
        </button>
      </div>
      <nav id="landing-mobile-menu" className="mobile-nav" aria-label="Navigasi mobile" hidden={!open}>
        {links}
        <Link className="lp-btn lp-btn--green" href="/customer/" onClick={close}>
          Cari makanan
        </Link>
        <Link className="mobile-login" href="/login/" onClick={close}>
          Sudah punya akun? Masuk
        </Link>
      </nav>
    </header>
  )
}
