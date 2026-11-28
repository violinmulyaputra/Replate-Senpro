'use client'

import { useState } from 'react'
import Field from '../ui/Field'
import PasswordField from '../ui/PasswordField'

export default function ResetFields({ pending, invalidLink, errors, showHint }: {
  pending: boolean
  invalidLink: boolean
  errors: Record<string, string>
  showHint: boolean
}) {
  const [values, setValues] = useState({ password: '', confirm: '' })
  const disabled = pending || invalidLink
  return (['password', 'confirm'] as const).map(name => {
    const first = name === 'password'
    const props = {
      name, required: true, minLength: 8, maxLength: 128, autoComplete: 'new-password',
      label: first ? 'Kata sandi baru' : 'Konfirmasi kata sandi',
      placeholder: invalidLink ? 'Tidak dapat diisi' : first ? 'Minimal 8 karakter' : 'Ulangi kata sandi',
      hint: first && showHint && !invalidLink ? 'Gunakan minimal 8 karakter.' : undefined,
      disabled, error: errors[name], value: invalidLink ? '' : values[name],
    }
    return disabled ? <Field key={name} {...props} type="password" readOnly />
      : <PasswordField key={name} {...props} onChange={e => setValues({ ...values, [name]: e.target.value })} />
  })
}
