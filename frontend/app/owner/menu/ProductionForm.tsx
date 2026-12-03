import { calendarDate } from '../../../lib/format'
import { useState, type FormEvent } from 'react'
import { ownerRequest, type Menu, type Production } from '../../../lib/menu-api'
import Icon from '../../ui/Icon'
import Notice from '../../ui/Notice'
import Field from '../../ui/Field'

type QuantityKey = 'producedQuantity' | 'soldQuantity' | 'surplusQuantity'
const fields: ReadonlyArray<readonly [QuantityKey, string]> = [
  ['producedQuantity', 'Diproduksi'],
  ['soldQuantity', 'Terjual reguler'],
  ['surplusQuantity', 'Surplus'],
]
const mismatch = 'Terjual reguler + surplus harus sama dengan jumlah diproduksi.'

type ProductionFormProps = {
  menu: Menu; record?: Production; date: string; token: string
  onClose: () => void; onSaved: () => void; onBusy: (busy: boolean) => void
}

/** Form catat/ubah produksi harian, tampil tepat di bawah baris menunya (desain pen.dev "Ubah Catatan Produksi"). */
export default function ProductionForm({ menu, record, date, token, onClose, onSaved, onBusy }: ProductionFormProps) {
  const [quantities, setQuantities] = useState({
    producedQuantity: record?.producedQuantity ?? 0,
    soldQuantity: record?.soldQuantity ?? 0,
    surplusQuantity: record?.surplusQuantity ?? 0,
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const balanced = quantities.soldQuantity + quantities.surplusQuantity === quantities.producedQuantity

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!balanced) {
      setError(mismatch)
      document.querySelector<HTMLInputElement>('#production-surplusQuantity')?.focus()
      return
    }
    setBusy(true)
    onBusy(true)
    setError('')
    try {
      await ownerRequest(`/api/owner/menus/${menu.menuId}/production/${date}`, token, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(quantities),
      })
      onSaved()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menyimpan produksi.')
    } finally {
      setBusy(false)
      onBusy(false)
    }
  }

  return <form className="pf-form" onSubmit={save} aria-busy={busy} aria-labelledby="pf-title" noValidate onKeyDown={event => {
    if (event.key === 'Escape' && !busy) onClose()
  }}>
    <header className="pf-head">
      <h3 id="pf-title">{record ? 'Ubah catatan produksi' : 'Catat produksi'}</h3>
      <p>{menu.name}</p>
      <small><Icon name="calendar" size={14} />{date ? calendarDate(date) : 'Tanggal belum dipilih'}</small>
    </header>
    <div className="pf-fields">
      {fields.map(([key, label]) => <Field key={key} id={`production-${key}`} label={label} suffix="porsi" type="number" inputMode="numeric"
        required min={0} step={1} disabled={busy} value={quantities[key]} aria-invalid={key === 'surplusQuantity' && error === mismatch} aria-describedby="pf-balance"
        onChange={event => {
          setQuantities(current => ({ ...current, [key]: Number(event.target.value) }))
          setError('')
        }} />)}
    </div>
    <Notice id="pf-balance" tone={balanced ? 'success' : 'warning'} role={null} live>
      {quantities.producedQuantity} diproduksi {balanced ? '=' : '≠'} {quantities.soldQuantity} terjual reguler + {quantities.surplusQuantity} surplus
    </Notice>
    {error && <Notice tone="error">{error}</Notice>}
    <div className="pf-actions">
      <button className="pf-cancel" type="button" disabled={busy} onClick={onClose}>Batal</button>
      <button className="pf-save" type="submit" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan catatan'}</button>
    </div>
  </form>
}
