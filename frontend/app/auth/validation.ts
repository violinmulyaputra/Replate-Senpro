type FieldState = Pick<HTMLInputElement, 'name' | 'value' | 'minLength' | 'maxLength'> & {
  validity: Pick<ValidityState, 'typeMismatch'>
}
export function fieldError(field: FieldState, password: string) {
  const { name, value, minLength, maxLength } = field
  if (name === 'email' && (!value || field.validity.typeMismatch)) return 'Masukkan alamat email yang valid.'
  const labels: Record<string, string> = {
    name: 'Nama lengkap', phone: 'Nomor telepon', password: 'Kata sandi', confirm: 'Konfirmasi kata sandi',
  }
  const label = labels[name]
  if (!value && !(name === 'password' && minLength === 8)) return label + ' wajib diisi.'
  if (name === 'confirm' && value !== password) return 'Konfirmasi kata sandi tidak sama.'
  if (value.length < minLength) return label + ' minimal ' + minLength + ' karakter.'
  if (maxLength >= 0 && value.length > maxLength) return label + ' maksimal ' + maxLength + ' karakter.'
  return ''
}
