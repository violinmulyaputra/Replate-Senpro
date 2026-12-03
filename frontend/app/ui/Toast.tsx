'use client'

import Link from 'next/link'
import { useEffect } from 'react'
import Icon from './Icon'
import './toast.css'

export type ToastMessage = { id: number; tone: 'success' | 'error'; title: string; text?: string; action?: { href: string; label: string; shortLabel?: string } }

const DURATION_MS = 4000

/** Notifikasi melayang di bawah layar yang hilang sendiri setelah beberapa detik. */
export default function Toast({ toast, onClose }: { toast: ToastMessage | null; onClose: () => void }) {
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(onClose, DURATION_MS)
    return () => window.clearTimeout(timer)
  }, [toast, onClose])

  return <div className="rp-toast-region" role={toast?.tone === 'error' ? 'alert' : 'status'} aria-live="polite">
    {toast && <div key={toast.id} className={`rp-toast rp-toast--${toast.tone}`}>
      <Icon name={toast.tone === 'error' ? 'alert-circle' : 'check-circle'} size={20} />
      <div className="rp-toast__body">
        <strong>{toast.title}</strong>
        {toast.text && <span>{toast.text}</span>}
      </div>
      {toast.action && <Link className="rp-toast__action" href={toast.action.href} aria-label={toast.action.label}>
        <span className={toast.action.shortLabel ? 'rp-toast__long' : undefined}>{toast.action.label}</span>
        {toast.action.shortLabel && <span className="rp-toast__short" aria-hidden="true">{toast.action.shortLabel}</span>}
      </Link>}
      <button type="button" className="rp-toast__close" aria-label="Tutup notifikasi" onClick={onClose}><Icon name="x" size={16} /></button>
    </div>}
  </div>
}
