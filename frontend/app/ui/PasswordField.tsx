'use client'

import { useState } from 'react'
import Field, { type FieldProps } from './Field'
import Icon from './Icon'

export default function PasswordField(props: Omit<FieldProps, 'type' | 'endAction'>) {
  const [visible, setVisible] = useState(false)
  const toggle = <button type="button" className="rp-password-toggle" disabled={props.disabled} aria-label={'Tampilkan ' + props.label.toLowerCase()} aria-pressed={visible} onClick={() => setVisible(!visible)}><Icon name={visible ? 'eye-off' : 'eye'} size={16}/>{visible ? 'Sembunyikan' : 'Tampilkan'}</button>
  return <Field {...props} type={visible ? 'text' : 'password'} endAction={toggle}/>
}
