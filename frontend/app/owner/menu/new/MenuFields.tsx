import Field, { TextAreaField } from '../../../ui/Field'
import type { MenuInput } from '../../../../lib/menu-api'
import MenuChoices from './MenuChoices'

const categories = ['Nasi & Lauk', 'Roti & Pastry', 'Salad & Healthy Bowl', 'Minuman', 'Lainnya', 'Pasta', 'Sup']
/** Nilai tersimpan tetap memakai format lama; label chip memakai nama pendek. */
const allergens = ['Gluten / Gandum', 'Dairy / Susu', 'Kacang / Nuts', 'Kedelai / Soy', 'Telur', 'Ikan', 'Kerang']
const allergenLabels: Record<string, string> = { 'Gluten / Gandum': 'Gluten', 'Dairy / Susu': 'Susu', 'Kacang / Nuts': 'Kacang', 'Kedelai / Soy': 'Kedelai' }
export const allergenLabel = (value: string) => allergenLabels[value] ?? value
const diets = ['Vegetarian', 'Vegan', 'Halal']
const MAX_TAGS = 8
const DESCRIPTION_MAX = 1000
const NOTE_MAX = 500

type Change = <K extends keyof MenuInput>(key: K, value: MenuInput[K]) => void

export default function MenuFields({ form, change, invalid, price, onPrice }: {
  form: MenuInput; change: Change; invalid: Partial<Record<string, string>>; price: string; onPrice: (price: string) => void
}) {
  function toggle(key: 'allergens' | 'dietTags', option: string) {
    change(key, form[key].includes(option) ? form[key].filter(value => value !== option) : [...form[key], option])
  }

  return <>
    <section className="rp-panel mf-card" aria-labelledby="mf-main">
      <h2 id="mf-main">Informasi utama</h2>
      <Field id="menu-name" name="name" label="Nama menu (wajib)" required minLength={2} maxLength={150} value={form.name}
        placeholder="Contoh: Nasi ayam bakar" error={invalid.name} onChange={event => change('name', event.target.value)}/>
      <TextAreaField id="menu-description" name="description" label="Deskripsi menu (wajib)" required minLength={2} maxLength={DESCRIPTION_MAX} rows={3} count
        value={form.description} placeholder="Tulis bahan utama dan rasa menu…" error={invalid.description}
        onChange={event => change('description', event.target.value)}/>
      <MenuChoices label="Kategori" options={[...new Set([...categories, form.category])]} values={[form.category]} name="category"
        onChange={option => change('category', option)}/>
      <Field id="menu-price" name="normalPrice" label="Harga normal per porsi" prefix="Rp" required type="number" inputMode="numeric" min={0} max={1000000000} step={1}
        value={price} placeholder="35000" error={invalid.normalPrice} onChange={event => onPrice(event.target.value)}/>
    </section>

    <section className="rp-panel mf-card" aria-labelledby="mf-allergen">
      <h2 id="mf-allergen">Alergen &amp; diet</h2>
      <p className="mf-lead">Periksa bahan dan risiko kontak silang sebelum mengaktifkan menu.</p>
      <MenuChoices label="Alergen" options={[...new Set([...allergens, ...form.allergens])]} values={form.allergens} name="allergens" multiple max={MAX_TAGS}
        labelOf={allergenLabel} onChange={option => toggle('allergens', option)}/>
      <MenuChoices label="Tag diet" options={[...new Set([...diets, ...form.dietTags])]} values={form.dietTags} name="diet" multiple max={MAX_TAGS}
        onChange={option => toggle('dietTags', option)}/>
      <TextAreaField id="menu-allergen-note" label="Catatan alergen" maxLength={NOTE_MAX} rows={2} count value={form.allergenNote ?? ''}
        placeholder="Tulis informasi tambahan…" onChange={event => change('allergenNote', event.target.value || null)}/>
    </section>

    <section className="rp-panel mf-card" aria-labelledby="mf-status">
      <h2 id="mf-status">Status menu</h2>
      <MenuChoices label="Ketersediaan menu" options={['Aktif', 'Nonaktif']} values={[form.isActive ? 'Aktif' : 'Nonaktif']} name="status"
        onChange={option => change('isActive', option === 'Aktif')}/>
      <p className="mf-lead">{form.isActive ? 'Menu aktif dapat dipakai untuk membuat listing surplus.' : 'Menu nonaktif tidak tampil untuk pembeli.'}</p>
    </section>
  </>
}
