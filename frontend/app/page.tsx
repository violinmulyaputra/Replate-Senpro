import Image from 'next/image'
import Link from 'next/link'
import type { Metadata } from 'next'
import Accordion from './ui/Accordion'
import Icon from './ui/Icon'
import Wordmark from './ui/Wordmark'
import './landing.css'

export const metadata: Metadata = {
  title: 'Beranda · Replate',
  description: 'Temukan makanan surplus layak konsumsi dengan harga lebih terjangkau. Bersama Replate, pembeli dan restoran memberi setiap porsi kesempatan kedua.',
}

const buyerSteps = [
  ['search', 'Pilih makanan', 'Lihat harga, porsi yang tersedia, dan jadwal pickup yang cocok.'],
  ['receipt', 'Pesan dan lihat status', 'Buat pesanan, lalu pantau statusnya dari menu Pesanan.'],
  ['store', 'Ambil dengan kode pickup', 'Datang sesuai jadwal, tunjukkan kode pickup, dan bawa tas sendiri.'],
] as const
const restaurantSteps = [
  ['Kelola menu dan produksi', 'Lengkapi menu dan catat produksi harian restoran.'],
  ['Tentukan listing surplus', 'Atur harga, jumlah porsi, dan jendela waktu pickup.'],
  ['Pantau dan verifikasi pickup', 'Lihat pesanan masuk dan cocokkan kode saat pelanggan datang.'],
]
const journey = [
  ['Masih enak di dapur', 'Dimasak untuk dinikmati.'],
  ['Ada porsi berlebih', 'Belum terjual, masih layak konsumsi.'],
  ['Ketemu pemilik baru', 'Dipesan dan diambil di restoran.'],
  ['Habis dinikmati', 'Makanan baik sampai ke meja makan.'],
]
const faq = [
  ['Apa itu makanan surplus?', 'Makanan berlebih yang belum terjual dan masih layak konsumsi.'],
  ['Apakah pesanan bisa diantar?', 'Belum. Pesanan diambil sendiri di restoran sesuai jendela waktu pickup.'],
  ['Bagaimana cara mengambil pesanan?', 'Datang sesuai jadwal pickup dan tunjukkan kode pickup dari menu Pesanan untuk diverifikasi restoran.'],
  ['Bagaimana restoran mulai menjual surplus?', 'Daftar sebagai Pemilik Resto, lengkapi restoran dan menu, catat produksi, lalu buat listing surplus.'],
]

function Brand() {
  return <Link href="/" aria-label="Replate — beranda"><Wordmark /></Link>
}

function SectionLinks() {
  return <><a href="#cara-kerja">Cara kerja</a><a href="#untuk-restoran">Untuk restoran</a><a href="#tanya-jawab">Tanya jawab</a></>
}

function AccountLinks() {
  return <div className="landing-accounts">
    <Link className="rp-btn rp-btn--secondary" href="/login/">Masuk</Link>
    <Link className="rp-btn rp-btn--primary" href="/register/">Daftar</Link>
  </div>
}

const journeyPhotos = [
  ['/customer-design/market-imgVeggieBowlSunriseCafe.jpg', 'Semangkuk sayuran segar dari dapur restoran'],
  ['/customer-design/market-imgSourdoughCroissantBox.jpg', 'Kotak croissant surplus yang masih layak'],
  ['/customer-design/market-imgNasiAyamPanggang.jpg', 'Nasi ayam panggang siap diambil'],
  ['/customer-design/market-imgMatchaLatteBottle.jpg', 'Matcha latte botol siap dinikmati'],
] as const

export default function Home() {
  return <div className="landing" id="atas">
    <a className="landing-skip" href="#konten">Langsung ke konten</a>
    <header className="landing-header">
      <Brand /><nav aria-label="Navigasi utama"><SectionLinks /></nav><AccountLinks />
    </header>
    <main id="konten">
      <section className="landing-panel landing-hero">
        <div className="landing-copy">
          <h1>Makanan baik,<br />lebih sedikit<br />terbuang</h1>
          <p>Makanan surplus yang masih layak dinikmati, dengan harga lebih bersahabat. Temukan porsimu atau tawarkan surplus dari restoranmu.</p>
          <div className="landing-actions">
            <Link className="rp-btn rp-btn--accent" href="/customer/">Jelajahi makanan</Link>
            <Link className="rp-btn rp-btn--secondary" href="/register/">Daftar sebagai mitra</Link>
          </div>
          <small>Ambil sendiri di restoran. Tanpa layanan antar.</small>
        </div>
        <Image className="landing-photo" src="/menu/veggie.jpg" width={430} height={430} alt="Semangkuk sayuran dan alpukat" unoptimized preload />
      </section>
      <section className="landing-buyers" id="cara-kerja">
        <h2>Pilih. Pesan. Ambil sendiri.</h2>
        <p>Untuk kamu yang ingin menikmati makanan baik dengan harga lebih bersahabat.</p>
        <div className="landing-steps">{buyerSteps.map(([icon, title, body]) =>
          <article key={title}><Icon name={icon} size={28} /><h3>{title}</h3><p>{body}</p></article>
        )}</div>
      </section>
      <section className="landing-panel landing-restaurant" id="untuk-restoran">
        <Image className="landing-photo" src="/restaurant/cover.jpg" width={440} height={460} alt="Suasana restoran mitra" unoptimized />
        <div className="landing-copy">
          <h2>Porsi berlebih,<br />bukan akhir cerita.</h2>
          <p>Untuk pemilik restoran yang ingin mengelola surplus dengan lebih teratur.</p>
          {restaurantSteps.map(([title, body]) => <div key={title}><h3>{title}</h3><p>{body}</p></div>)}
          <Link className="rp-btn rp-btn--accent" href="/register/">Daftar sebagai mitra</Link>
        </div>
      </section>
      <section className="landing-journey">
        <h2>Perjalanan setiap porsi</h2>
        <div className="landing-journey-photos">{journeyPhotos.map(([src, alt]) => <Image key={src} className="landing-photo" src={src} width={300} height={224} alt={alt} unoptimized />)}</div>
        <ol>{journey.map(([title, body], i) => <li key={title}><span aria-hidden="true">{i + 1}</span><h3>{title}</h3><p>{body}</p></li>)}</ol>
      </section>
      <section className="landing-faq" id="tanya-jawab">
        <h2>Yang perlu kamu tahu</h2>
        {faq.map(([question, answer], i) => <Accordion key={question} question={question} open={i === 0}>{answer}</Accordion>)}
      </section>
      <section className="landing-closing"><h2>Ada porsi untukmu.<br />Ada peluang untuk restoranmu.</h2><AccountLinks /></section>
    </main>
    <footer className="landing-footer">
      <nav aria-label="Navigasi footer"><Brand /><SectionLinks /><a href="#atas">Kembali ke atas</a></nav>
      <small>Replate • Makanan baik, lebih sedikit terbuang.</small>
    </footer>
  </div>
}
