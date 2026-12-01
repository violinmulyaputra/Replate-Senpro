import { useState, type FormEvent } from 'react'
import { ownerRequest, type Menu, type Production } from '../../../lib/menu-api'
import Field from '../../ui/Field'
import StateBlock from '../../ui/StateBlock'

const fields = [
  ['producedQuantity', 'Diproduksi'],
  ['soldQuantity', 'Terjual reguler'],
  ['surplusQuantity', 'Surplus', 'Jumlah porsi yang belum terjual.'],
] as const
const mismatch = 'Terjual + surplus harus sama dengan jumlah diproduksi.'

export default function ProductionForm({ menu, record, date, token, onClose, onSaved, onBusy }: {
  menu: Menu; record?: Production; date: string; token: string; onClose: () => void; onSaved: () => void; onBusy: (busy: boolean) => void
}) {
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
  const label = date ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'Asia/Jakarta' }).format(new Date(date)) : 'Tanggal belum dipilih'
  return <form className="op-card rp-menu-stack" onSubmit={save} aria-busy={busy} onKeyDown={event => {
    if (event.key === 'Escape' && !busy) onClose()
  }}>
    <h2>Catat produksi • {menu.name}</h2>
    <p>{label} • Satu catatan per menu per tanggal.</p>
    {error && <StateBlock variant="error" title={error === mismatch ? 'Periksa jumlah produksi.' : error}/>}
    {fields.map(([key, name, hint]) => <Field key={key} id={`production-${key}`} label={name} hint={hint}
      type="number" required min={0} step={1} disabled={busy} value={quantities[key]}
      error={key === 'surplusQuantity' && error === mismatch ? mismatch : undefined}
      onChange={event => {
        setQuantities(current => ({ ...current, [key]: Number(event.target.value) }))
        setError('')
      }}
    />)}
    <small>{quantities.producedQuantity} diproduksi {balanced ? '=' : '≠'} {quantities.soldQuantity} terjual reguler + {quantities.surplusQuantity} surplus. Simpan ulang memperbarui catatan.</small>
    <button className="rp-btn rp-btn--primary" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan catatan'}</button>
    <button className="rp-btn rp-btn--secondary" type="button" disabled={busy} onClick={onClose}>Batal</button>
  </form>
}
