'use client'

import Link from 'next/link'
import AuthLayout from './auth/AuthLayout'
import ResetFields from './auth/ResetFields'
import Field from './ui/Field'
import PasswordField from './ui/PasswordField'
import RoleChoice from './ui/RoleChoice'
import StateBlock from './ui/StateBlock'
import Icon from './ui/Icon'
import { fieldError } from './auth/validation'
import { useRouter } from 'next/navigation'
import { useEffect, useState, type FormEvent } from 'react'
import { apiUrl } from '../lib/api'
import { safeReturnPath } from '../lib/return-url.mjs'
import { saveSession, type Session } from '../lib/session'

type Mode = 'login' | 'register' | 'forgot' | 'reset'
type Role = 'Customer' | 'RestaurantOwner'
const ROLE_REQUIRED = 'Pilih peran akun terlebih dahulu.'

async function post<T>(path: string, body: object): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${apiUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  } catch {
    throw new Error('Tidak dapat terhubung ke server. Coba lagi nanti.')
  }
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as {
      title?: string
    } | null
    const messages: Record<string, string> = {
      'Invalid email or password.': 'Email atau kata sandi salah.',
      'Email is already registered.': 'Email sudah terdaftar.',
      'Password reset is unavailable.':
        'Reset kata sandi belum tersedia. Coba lagi nanti.',
      'Reset link is invalid or expired.':
        'Tautan reset tidak valid atau sudah kedaluwarsa.',
    }
    throw new Error(
      messages[data?.title ?? ''] ??
        data?.title ??
        'Permintaan gagal. Coba lagi.',
    )
  }
  return response.status === 204
    ? (undefined as T)
    : (response.json() as Promise<T>)
}

export default function AuthScreen({ mode, token = '' }: { mode: Mode; token?: string }) {
  const router = useRouter()
  const [role, setRole] = useState<Role | null>(mode === 'register' ? null : 'Customer')
  // Tautan mitra di landing membuka /register/?role=owner supaya peran Pemilik Resto langsung terpilih.
  // Dibaca setelah mount karena halaman ini di-export statis.
  useEffect(() => {
    void (async () => {
      if (new URLSearchParams(window.location.search).get('role') === 'owner') setRole('RestaurantOwner')
    })()
  }, [])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [remember, setRemember] = useState(false)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const invalidLink = mode === 'reset' && (!token || error === 'Tautan reset tidak valid atau sudah kedaluwarsa.')
  const feedback = mode === 'reset' && !token ? 'Tautan reset tidak valid.' : error

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || invalidLink || message) return
    setError('')
    const form = event.currentTarget
    const data = new FormData(form)
    const value = (key: string) => String(data.get(key) ?? '')
    const [name, email, phone, password] = ['name', 'email', 'phone', 'password'].map(value)
    const invalid: Record<string, string> = {}
    if (mode === 'register' && !role) invalid.role = ROLE_REQUIRED
    for (const field of form.querySelectorAll<HTMLInputElement>('input[required]')) {
      const issue = fieldError(field, password)
      if (issue) invalid[field.name] = issue
    }
    setErrors(invalid)
    const first = Object.keys(invalid)[0]
    if (first) {
      form.querySelector<HTMLInputElement>(`input[name="${first}"]`)?.focus()
      return
    }
    setPending(true)
    try {
      if (mode === 'forgot') {
        await post('/api/auth/forgot-password', { email })
        setMessage(
          'Jika email terdaftar, tautan reset akan dikirim. Periksa kotak masuk Anda.',
        )
      } else if (mode === 'reset') {
        await post('/api/auth/reset-password', { token, password })
        setMessage('Kata sandi berhasil diperbarui. Silakan masuk kembali.')
      } else {
        const session = await post<Session>(
          mode === 'login' ? '/api/auth/login' : '/api/auth/register',
          mode === 'login'
            ? { email, password }
            : { name, email, phone, password, role },
        )
        if (mode === 'login' && session.role !== role)
          throw new Error('Peran yang dipilih tidak sesuai dengan akun ini.')
        saveSession(session, mode === 'login' && remember)
        // ?next= is set when a guest was browsing; only validated /customer/ paths are honoured.
        const next = safeReturnPath(new URLSearchParams(window.location.search).get('next'))
        router.push(
          session.role === 'RestaurantOwner' ? '/owner/' : (next ?? '/customer/'),
        )
      }
    } catch (cause) {
      const feedback = cause instanceof Error ? cause.message : 'Terjadi kesalahan. Coba lagi.'
      if (isRegister && feedback === 'Email sudah terdaftar.') {
        setErrors({ email: feedback })
      } else {
        setError(feedback)
      }
    } finally {
      setPending(false)
    }
  }

  const isLogin = mode === 'login'
  const isRegister = mode === 'register'
  const [title, intro, action] = {
    login: ['Masuk ke Replate', '', 'Masuk'],
    register: ['Buat akun Replate', '', 'Buat akun'],
    forgot: ['Lupa kata sandi?', 'Masukkan email akunmu. Tautan untuk mengatur ulang kata sandi akan dikirim ke email tersebut.', 'Kirim tautan reset'],
    reset: ['Atur ulang kata sandi', 'Buat kata sandi baru untuk akunmu.', 'Simpan kata sandi'],
  }[mode]
  const showHints = !pending && !error && !Object.values(errors).some(Boolean)
  const field = (name: string) => ({ name, required: true, disabled: pending, error: errors[name] })
  return (
    <AuthLayout register={isRegister}>
      <form className={'auth-card' + (mode === 'forgot' || mode === 'reset' ? ' auth-' + mode : '')} onSubmit={submit} noValidate aria-busy={pending}
        onChange={(event) => {
          if (!(event.target instanceof HTMLInputElement)) return
          const name = event.target.name
          if (errors[name]) setErrors({ ...errors, [name]: '' })
          if (error) setError('')
        }}>
        <header><h1>{title.split(/(Replate)/).map((part, index) => part === 'Replate' ? <span key={index}>{part}</span> : part)}</h1>{intro && <p>{intro}</p>}</header>
        {(isLogin || isRegister) && <RoleChoice<Role> name="role" value={role} onChange={setRole}
          disabled={pending} label={isLogin ? 'Masuk sebagai' : 'Peran akun (wajib)'}
          options={[
            { value: 'Customer', label: 'Customer' },
            { value: 'RestaurantOwner', label: 'Pemilik Resto' },
          ]} />}
        {errors.role && <p className="rp-field__error auth-role-error" id="role-error" role="alert"><Icon name="alert-circle" size={16} />{errors.role}</p>}
        {feedback && <StateBlock variant="error" title={feedback} />}
        {isRegister && <Field {...field('name')} label="Nama lengkap" minLength={2} maxLength={100}
          autoComplete="name" placeholder="Masukkan nama lengkap" />}
        {mode !== 'reset' && !message && <Field {...field('email')} label="Email" type="email"
          autoComplete="email" placeholder="nama@email.com" />}
        {isRegister && <Field {...field('phone')} label="Nomor telepon" type="tel" minLength={6} maxLength={30}
          autoComplete="tel" placeholder="+62 812 3456 7890" hint={showHints ? 'Gunakan nomor telepon aktif.' : undefined} />}
        {(isLogin || isRegister) && <PasswordField {...field('password')} label="Kata sandi"
          minLength={isLogin ? undefined : 8} maxLength={128}
          autoComplete={isLogin ? 'current-password' : 'new-password'}
          hint={isRegister && showHints ? 'Gunakan minimal 8 karakter.' : undefined}
          placeholder={isRegister ? 'Minimal 8 karakter' : 'Masukkan kata sandi'} />}
        {isRegister && <PasswordField {...field('confirm')} label="Konfirmasi kata sandi"
          minLength={8} maxLength={128} autoComplete="new-password" placeholder="Ulangi kata sandi" />}
        {mode === 'reset' && !message && <ResetFields pending={pending} invalidLink={invalidLink} errors={errors} showHint={showHints} />}
        {isLogin && <div className="auth-options">
          <label><input type="checkbox" checked={remember} disabled={pending}
            onChange={(event) => setRemember(event.target.checked)} /> Ingat saya</label>
          <Link href="/forgot-password/">Lupa kata sandi?</Link>
        </div>}
        {message && <StateBlock variant="success" title={message} />}
        {!message && <button className="rp-btn rp-btn--primary rp-btn--block" disabled={pending || invalidLink} type="submit">
          {pending && (isLogin || isRegister) && <Icon name="loading" size={16} />}{pending ? 'Memproses…' : action}
        </button>}
        <p className="auth-footer">
          {isLogin ? <>Belum punya akun? <Link href="/register/">Daftar</Link></>
            : isRegister ? <>Sudah punya akun? <Link href="/login/">Masuk</Link></>
            : <Link href="/login/">Kembali ke Masuk</Link>}
        </p>
      </form>
    </AuthLayout>
  )
}
