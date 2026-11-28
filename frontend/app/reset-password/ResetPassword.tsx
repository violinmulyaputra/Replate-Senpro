'use client'

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import AuthScreen from '../AuthScreen'

function ResetForm() {
  const token = useSearchParams().get('token') ?? ''
  return <AuthScreen key={token} mode="reset" token={token} />
}

export default function ResetPassword() {
  return <Suspense fallback={<p role="status">Memuat…</p>}><ResetForm /></Suspense>
}
