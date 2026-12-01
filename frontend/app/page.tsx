import Image from 'next/image'
import Link from 'next/link'
import type { Metadata } from 'next'
import { Manrope } from 'next/font/google'
import Icon, { type IconName } from './ui/Icon'
import LandingFaq from './ui/LandingFaq'
import LandingHeader from './ui/LandingHeader'
import LandingOffers from './ui/LandingOffers'
import LandingScroll from './ui/LandingScroll'
import LandingLogo from './ui/LandingLogo'
import './landing.css'
import './landing-live.css'

export const metadata: Metadata = {
  title: 'Beranda · Replate',
  description:
    'Temukan makanan surplus layak konsumsi dengan harga lebih terjangkau. Bersama Replate, pembeli dan restoran memberi setiap porsi kesempatan kedua.',
}

const manrope = Manrope({ subsets: ['latin'], variable: '--font-manrope' })

interface Category {
  title: [string, string]
  note: string
  photo: string
  alt: string
  tone: 'deep' | 'soft' | 'warm'
}

interface Benefit {
  icon: IconName
  title: string
  body: string
}


const categories: Category[] = [
  {
    title: ['Roti &', 'pastry'],
    note: 'Roti, croissant, dan kue kering',
    photo: '/landing/pastry.jpg',
    alt: 'Croissant di atas meja bakery',
    tone: 'deep',
  },
  {
    title: ['Makanan', 'berat'],
    note: 'Nasi, mi, dan lauk siap santap',
    photo: '/landing/rice-bowl.jpg',
    alt: 'Semangkuk nasi dengan sayuran',
    tone: 'soft',
  },
  {
    title: ['Camilan', 'manis'],
    note: 'Kue dan dessert',
    photo: '/landing/cake.jpg',
    alt: 'Sepotong kue cokelat dengan stroberi',
    tone: 'warm',
  },
]

const benefits: Benefit[] = [
  { icon: 'wallet', title: 'Harga lebih hemat', body: 'Harga surplus ditentukan restoran' },
  { icon: 'utensils', title: 'Masih layak konsumsi', body: 'Belum terjual, bukan sisa piring' },
  { icon: 'bag', title: 'Ambil di restoran', body: 'Datang sesuai jam pickup' },
  { icon: 'leaf', title: 'Kurangi food waste', body: 'Porsi berlebih tidak dibuang' },
]

const steps = [
  ['Pilih', 'Cek harga, sisa porsi, dan jam pickup'],
  ['Pesan', 'Pantau status pesanan dari menu Pesanan'],
  ['Ambil', 'Tunjukkan kode pickup di restoran'],
] as const

const faq = [
  ['Perlu akun untuk melihat makanan?', 'Tidak. Akun baru dibutuhkan saat kamu memesan.'],
  ['Apa itu makanan surplus?', 'Makanan berlebih yang belum terjual dan masih layak konsumsi.'],
  ['Apakah pesanan bisa diantar?', 'Belum. Pesanan diambil sendiri di restoran sesuai jam pickup.'],
  ['Bagaimana cara membayar?', 'Di restoran, saat mengambil pesanan dengan kode pickup.'],
  [
    'Bagaimana restoran mulai menjual surplus?',
    'Daftar sebagai Pemilik Resto, lengkapi menu, catat produksi, lalu buat listing surplus.',
  ],
] as const

function Hero(): React.JSX.Element {
  return (
    <section className="lp-wrap hero-wrap" aria-labelledby="hero-title">
      <div className="hero">
        <div className="hero-copy">
          <h1 id="hero-title">
            <span className="hero-line">
              <span data-hero-line>Makanan restoran,</span>
            </span>
            <span className="hero-line">
              <span data-hero-line>harga lebih hemat</span>
            </span>
          </h1>
          <p className="hero-lead" data-hero-item>
            Pesan porsi berlebih yang masih layak dari restoran terdekat. Ambil sendiri sesuai jam
            pickup.
          </p>
          <Link className="lp-btn lp-btn--green" href="/customer/" data-hero-item>
            Lihat makanan tersedia
          </Link>
          <small className="hero-note-text" data-hero-item>
            Pickup di restoran, tanpa antar
          </small>
        </div>
        <div className="hero-photo" data-hero-photo>
          <Image
            src="/landing/hero.jpg"
            alt="Kotak berisi croissant, roti, dan salad sayuran"
            width={768}
            height={1376}
            sizes="(max-width: 900px) 100vw, 40vw"
            unoptimized
            preload
          />
        </div>
        <div className="hero-card" data-hero-card>
          <span className="hero-card-icon">
            <Icon name="bag" size={22} />
          </span>
          <div>
            <strong>Ambil dengan kode pickup</strong>
            <p>Tunjukkan kodenya di restoran saat mengambil pesanan</p>
          </div>
        </div>
      </div>
    </section>
  )
}

function Categories(): React.JSX.Element {
  return (
    <section className="lp-wrap categories" aria-labelledby="kategori-title">
      <div className="section-head">
        <h2 id="kategori-title">Cari sesuai selera</h2>
        <p>Roti, makanan berat, atau camilan manis</p>
      </div>
      <div className="category-grid" data-reveal-group>
        {categories.map((item) => (
          <Link
            key={item.photo}
            href="/customer/"
            className={`category-tile category-tile--${item.tone}`}
          >
            <span className="category-copy">
              <strong>
                {item.title[0]}
                <br />
                {item.title[1]}
              </strong>
              <span>{item.note}</span>
            </span>
            <Image
              className="category-photo"
              src={item.photo}
              alt={item.alt}
              width={520}
              height={520}
              unoptimized
              data-category-photo
            />
            <span className="category-arrow" aria-hidden="true">
              <Icon name="arrow-up-right" size={18} />
            </span>
          </Link>
        ))}
      </div>
    </section>
  )
}

function Benefits(): React.JSX.Element {
  return (
    <section className="lp-wrap benefits" aria-label="Keunggulan Replate">
      <ul data-reveal-group>
        {benefits.map((item) => (
          <li key={item.title}>
            <span className="benefit-icon">
              <Icon name={item.icon} size={28} />
            </span>
            <div>
              <strong>{item.title}</strong>
              <p>{item.body}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function HowItWorks(): React.JSX.Element {
  return (
    <section className="lp-wrap how" id="cara-kerja" aria-labelledby="cara-kerja-title">
      <div className="how-intro" data-reveal>
        <h2 id="cara-kerja-title">
          Tiga langkah,
          <br />
          lalu ambil sendiri
        </h2>
        <p>Tanpa antar. Bayar di restoran saat mengambil pesanan.</p>
      </div>
      <ol className="how-steps" data-reveal-group>
        {steps.map(([title, body], index) => (
          <li key={title}>
            <span>0{index + 1}</span>
            <strong>{title}</strong>
            <p>{body}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}

function Offers(): React.JSX.Element {
  return (
    <section
      className="lp-wrap offers"
      id="pilihan-makanan"
      aria-labelledby="pilihan-makanan-title"
    >
      <div className="offers-head" data-reveal>
        <div>
          <h2 id="pilihan-makanan-title">
            Tersedia sekarang,
            <br />
            sebelum habis
          </h2>
          <p>Listing aktif dari restoran mitra. Lihat tanpa akun.</p>
        </div>
        <Link className="offers-all" href="/customer/">
          Lihat semua
          <Icon name="arrow-right" size={16} />
        </Link>
      </div>
      <LandingOffers />
      <p className="offers-info" data-reveal>
        <Icon name="info" size={20} />
        Surplus adalah makanan berlebih yang belum terjual, bukan sisa makanan pelanggan.
      </p>
    </section>
  )
}

function RestaurantBanner(): React.JSX.Element {
  return (
    <section className="lp-wrap partner-wrap" id="untuk-restoran" aria-labelledby="mitra-title">
      <div className="partner" data-reveal>
        <div className="partner-copy">
          <p className="eyebrow">Untuk restoran &amp; kafe</p>
          <h2 id="mitra-title">
            Surplus jadi pemasukan,
            <br />
            bukan sampah
          </h2>
          <ul className="partner-points">
            <li>Catat produksi harian</li>
            <li>Terbitkan listing dengan harga dan jam pickup</li>
            <li>Verifikasi pesanan lewat kode</li>
          </ul>
          <Link className="lp-btn lp-btn--accent" href="/register/">
            Daftar sebagai mitra
          </Link>
        </div>
        <div className="partner-photo">
          <Image
            src="/landing/kitchen.jpg"
            alt="Juru masak menata hidangan di dapur restoran"
            width={1080}
            height={1620}
            sizes="(max-width: 900px) 100vw, 40vw"
            unoptimized
            data-parallax
          />
        </div>
      </div>
    </section>
  )
}

function Faq(): React.JSX.Element {
  return (
    <section className="lp-wrap faq" id="tanya-jawab" aria-labelledby="faq-title">
      <div className="how-intro" data-reveal>
        <h2 id="faq-title">Pertanyaan umum</h2>
        <p>Jawaban singkat sebelum mulai</p>
      </div>
      <LandingFaq items={faq} />
    </section>
  )
}

function Footer(): React.JSX.Element {
  return (
    <footer className="landing-footer">
      <div className="lp-wrap footer-inner">
        <div className="footer-main">
          <div className="footer-brand">
            <LandingLogo height={40} />
            <p>Makanan baik, lebih sedikit terbuang</p>
          </div>
          <nav aria-label="Navigasi footer">
            <a href="#pilihan-makanan">Pilihan makanan</a>
            <a href="#cara-kerja">Cara kerja</a>
            <a href="#untuk-restoran">Untuk restoran</a>
            <a href="#tanya-jawab">FAQ</a>
            <Link href="/login/">Masuk</Link>
          </nav>
        </div>
        <div className="footer-bottom">
          <small>© 2026 Replate</small>
          <small>Pickup di restoran. Tanpa layanan antar.</small>
        </div>
      </div>
    </footer>
  )
}

export default function Home(): React.JSX.Element {
  return (
    <div className={`landing ${manrope.variable}`} id="atas">
      <a className="landing-skip" href="#konten">
        Langsung ke konten
      </a>
      <LandingHeader />
      <main id="konten">
        <Hero />
        <Categories />
        <Benefits />
        <HowItWorks />
        <Offers />
        <RestaurantBanner />
        <Faq />
      </main>
      <Footer />
      <LandingScroll />
    </div>
  )
}
