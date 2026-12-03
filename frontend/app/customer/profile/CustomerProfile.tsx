'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { apiUrl } from '../../../lib/api'
import { readCart } from '../../../lib/customer-api'
import { loginUrl } from '../../../lib/return-url.mjs'
import { clearSession, readSession, updateSession } from '../../../lib/session'
import Icon, { type IconName } from '../../ui/Icon'
import Notice from '../../ui/Notice'
import Toast, { type ToastMessage } from '../../ui/Toast'
import CustomerNav from '../CustomerNav'

type Profile = { name: string; email: string; phone: string | null }

const messages: Record<string, string> = {
  'Email is already registered.': 'Email ini sudah dipakai akun lain.',
  'Current password is incorrect.': 'Kata sandi saat ini salah.',
  'Invalid profile data.': 'Periksa lagi nama, email, dan nomor ponsel.',
  'Invalid password data.': 'Kata sandi baru minimal 8 karakter.',
  'Unauthorized.': 'Sesi berakhir. Silakan masuk kembali.',
}
const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()

/** Account endpoints; 204 responses return null. Errors carry the backend title, translated when known. */
async function account<T>(path: string, token: string, init?: RequestInit): Promise<T | null> {
  let response: Response
  try {
    response = await fetch(`${apiUrl}${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...init?.headers } })
  } catch {
    throw new Error('Tidak dapat terhubung ke server.')
  }
  if (!response.ok) {
    const title = ((await response.json().catch(() => null)) as { title?: string } | null)?.title
    throw new Error((title && messages[title]) || title || `Permintaan gagal (${response.status}).`)
  }
  return response.status === 204 ? null : response.json() as Promise<T>
}

export default function CustomerProfile() {
  const router = useRouter()
  const [token, setToken] = useState<string | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [cartCount, setCartCount] = useState(0)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<Profile>({ name: '', email: '', phone: '' })
  const [changingPassword, setChangingPassword] = useState(false)
  const [passwords, setPasswords] = useState({ current: '', next: '', confirm: '' })
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState('')
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const closeToast = useCallback(() => setToast(null), [])

  // Sesi dibaca setelah mount karena halaman diekspor statis; data lalu disegarkan dari server.
  useEffect(() => {
    void (async () => {
      const session = readSession()
      if (session?.role !== 'Customer') { router.replace(loginUrl('/customer/profile/')); return }
      setToken(session.token)
      setProfile({ name: session.name, email: session.email, phone: session.phone ?? null })
      setCartCount(readCart().reduce((sum, item) => sum + item.quantity, 0))
      try {
        const fresh = await account<Profile>('/api/account', session.token)
        if (fresh) {
          setProfile(fresh)
          updateSession(fresh)
        }
      } catch {
        // Data dari sesi tetap ditampilkan bila server belum dapat dihubungi.
      }
    })()
  }, [router])

  function startEdit() {
    if (!profile) return
    setDraft({ ...profile, phone: profile.phone ?? '' })
    setFormError('')
    setChangingPassword(false)
    setEditing(true)
  }

  async function saveProfile(event: FormEvent) {
    event.preventDefault()
    if (!token || busy) return
    setBusy(true)
    setFormError('')
    try {
      const saved = await account<Profile>('/api/account', token, { method: 'PATCH', body: JSON.stringify({ ...draft, phone: draft.phone?.trim() || null }) })
      if (saved) {
        setProfile(saved)
        updateSession(saved)
      }
      setEditing(false)
      setToast({ id: Date.now(), tone: 'success', title: 'Profil disimpan' })
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : 'Profil belum dapat disimpan.')
    } finally {
      setBusy(false)
    }
  }

  async function savePassword(event: FormEvent) {
    event.preventDefault()
    if (!token || busy) return
    if (passwords.next !== passwords.confirm) { setFormError('Konfirmasi kata sandi baru tidak sama.'); return }
    setBusy(true)
    setFormError('')
    try {
      await account('/api/account/password', token, { method: 'POST', body: JSON.stringify({ currentPassword: passwords.current, newPassword: passwords.next }) })
      setPasswords({ current: '', next: '', confirm: '' })
      setChangingPassword(false)
      setToast({ id: Date.now(), tone: 'success', title: 'Kata sandi diperbarui' })
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : 'Kata sandi belum dapat diubah.')
    } finally {
      setBusy(false)
    }
  }

  function logout() {
    clearSession()
    router.replace('/login/')
  }

  const rows: Array<{ icon: IconName; label: string; value: string | null | undefined }> = [
    { icon: 'user', label: 'Nama lengkap', value: profile?.name },
    { icon: 'mail', label: 'Email', value: profile?.email },
    { icon: 'phone', label: 'Nomor ponsel', value: profile?.phone },
  ]

  return <main className="customer-app">
    <CustomerNav cartCount={cartCount} active="profile" />
    <div className="cs-page profile-page">
      <header className="profile-head">
        <h1>Profil saya</h1>
        <p>Kelola informasi dan keamanan akunmu.</p>
      </header>
      {profile && <div className="profile-layout">
        <section className="profile-card" aria-label="Identitas akun">
          <span className="profile-card__avatar" aria-hidden="true">{initials(profile.name) || <Icon name="user" />}</span>
          <div>
            <strong>{profile.name}</strong>
            <span>Akun pembeli Replate</span>
          </div>
        </section>

        <div className="profile-main">
          <section className="profile-section" aria-labelledby="profile-info-title">
            <div className="profile-section__head">
              <h2 id="profile-info-title">Informasi pribadi</h2>
              {!editing && <button type="button" className="profile-pill" onClick={startEdit}>Edit profil</button>}
            </div>
            {editing
              ? <form className="profile-form" onSubmit={saveProfile}>
                <label className="rp-field"><span className="rp-field__label">Nama lengkap</span><input className="rp-input" required minLength={2} maxLength={100} autoComplete="name" value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} /></label>
                <label className="rp-field"><span className="rp-field__label">Email</span><input className="rp-input" required type="email" maxLength={255} autoComplete="email" value={draft.email} onChange={event => setDraft({ ...draft, email: event.target.value })} /></label>
                <label className="rp-field"><span className="rp-field__label">Nomor ponsel <em>(opsional)</em></span><input className="rp-input" type="tel" maxLength={30} autoComplete="tel" placeholder="Contoh: 0812 3456 7890" value={draft.phone ?? ''} onChange={event => setDraft({ ...draft, phone: event.target.value })} /></label>
                {formError && <Notice tone="error">{formError}</Notice>}
                <div className="profile-form__actions">
                  <button type="submit" className="profile-pill" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan perubahan'}</button>
                  <button type="button" className="profile-ghost" disabled={busy} onClick={() => { setEditing(false); setFormError('') }}>Batal</button>
                </div>
              </form>
              : <dl className="profile-list">
                {rows.map(row => <div key={row.label}>
                  <Icon name={row.icon} size={18} />
                  <dt>{row.label}</dt>
                  <dd className={row.value ? undefined : 'is-empty'}>{row.value || 'Belum ditambahkan'}</dd>
                </div>)}
              </dl>}
          </section>

          <section className="profile-section" aria-labelledby="profile-security-title">
            <h2 id="profile-security-title">Keamanan akun</h2>
            <div className="profile-actions">
              <button type="button" className="profile-action" aria-expanded={changingPassword}
                onClick={() => { setChangingPassword(value => !value); setEditing(false); setFormError('') }}>
                <Icon name="lock" size={18} />
                <span><strong>Ubah kata sandi</strong><small>Masukkan kata sandi saat ini dan yang baru</small></span>
                <Icon name="chevron-right" size={17} />
              </button>
              {changingPassword && <form className="profile-form profile-form--password" onSubmit={savePassword}>
                <label className="rp-field"><span className="rp-field__label">Kata sandi saat ini</span><input className="rp-input" required type="password" autoComplete="current-password" value={passwords.current} onChange={event => setPasswords({ ...passwords, current: event.target.value })} /></label>
                <label className="rp-field"><span className="rp-field__label">Kata sandi baru</span><input className="rp-input" required type="password" minLength={8} maxLength={128} autoComplete="new-password" value={passwords.next} onChange={event => setPasswords({ ...passwords, next: event.target.value })} /></label>
                <label className="rp-field"><span className="rp-field__label">Ulangi kata sandi baru</span><input className="rp-input" required type="password" minLength={8} maxLength={128} autoComplete="new-password" value={passwords.confirm} onChange={event => setPasswords({ ...passwords, confirm: event.target.value })} /></label>
                {formError && <Notice tone="error">{formError}</Notice>}
                <div className="profile-form__actions">
                  <button type="submit" className="profile-pill" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan kata sandi'}</button>
                  <Link className="profile-ghost" href="/forgot-password/">Lupa kata sandi?</Link>
                </div>
              </form>}
              <button type="button" className="profile-action profile-action--danger" onClick={logout}>
                <Icon name="logout" size={18} />
                <span><strong>Keluar dari akun</strong></span>
              </button>
            </div>
          </section>
        </div>
      </div>}
    </div>
    <Toast toast={toast} onClose={closeToast} />
  </main>
}
