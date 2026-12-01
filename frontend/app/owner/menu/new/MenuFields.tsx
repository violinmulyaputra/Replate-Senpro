import Field from '../../../ui/Field'
import Icon from '../../../ui/Icon'
import type { MenuInput } from '../../../../lib/menu-api'

const categories = ['Nasi & Lauk', 'Roti & Pastry', 'Salad & Healthy Bowl', 'Minuman', 'Lainnya', 'Pasta', 'Sup']
const allergens = ['Gluten / Gandum', 'Dairy / Susu', 'Kacang / Nuts', 'Kedelai / Soy', 'Telur', 'Ikan', 'Kerang']
const diets = ['Vegetarian', 'Vegan', 'Halal']

type Change = <K extends keyof MenuInput>(key: K, value: MenuInput[K]) => void

function Choices({ label, options, values, name, multiple, max, onChange }: {
  label: string; options: string[]; values: string[]; name: string; multiple?: boolean; max?: number; onChange: (value: string) => void
}) {
  return <fieldset className={`rp-menu-options rp-menu-options--${name}`}>
    <legend>{label}</legend>
    <div>{options.map(option => <label className="op-chip" key={option}>
      <input type={multiple ? 'checkbox' : 'radio'} name={name} value={option} checked={values.includes(option)}
        disabled={max !== undefined && values.length >= max && !values.includes(option)}
        onChange={() => onChange(option)}/>{option.replaceAll(' / ', '/')}
    </label>)}</div>
  </fieldset>
}

export default function MenuFields({ form, change, invalid, price, onPrice }: {
  form: MenuInput; change: Change; invalid: Partial<Record<string, string>>; price: string; onPrice: (price: string) => void
}) {
  function toggle(key: 'allergens' | 'dietTags', option: string) {
    change(key, form[key].includes(option) ? form[key].filter(value => value !== option) : [...form[key], option])
  }

  return <>
    <section className="op-card rp-menu-stack">
      <h2>Informasi utama</h2>
      <Field name="name" label="Nama menu (wajib)" placeholder="Belum diisi" required minLength={2} maxLength={150}
        value={form.name} error={invalid.name} onChange={event => change('name', event.target.value)}/>
      <div className="rp-field">
        <label className="rp-field__label" htmlFor="menu-description">Deskripsi menu (wajib)</label>
        <textarea className="rp-input" id="menu-description" name="description" required minLength={2} maxLength={1000}
          value={form.description} placeholder="Tulis deskripsi menu (wajib)…" aria-invalid={Boolean(invalid.description)}
          aria-describedby={invalid.description ? 'menu-description-error menu-description-count' : 'menu-description-count'}
          onChange={event => change('description', event.target.value)}/>
        {invalid.description && <small className="rp-field__error" id="menu-description-error" role="alert"><Icon name="alert-circle" size={16}/>{invalid.description}</small>}
        <small id="menu-description-count" className="rp-menu-count">{form.description.length}/1000 karakter</small>
      </div>
      <Choices label="Kategori" options={[...new Set([...categories, form.category])]} values={[form.category]} name="category"
        onChange={option => change('category', option)}/>
      <Field name="normalPrice" label="Harga normal (Rp)" placeholder="Belum diisi" required type="number" min={0} max={1000000000}
        step={1} value={price} error={invalid.normalPrice} hint="Harga normal per porsi"
        onChange={event => onPrice(event.target.value)}/>
    </section>
    <section className="op-card rp-menu-stack">
      <h2>Alergen &amp; diet</h2>
      <Choices label="Alergen" options={[...new Set([...allergens, ...form.allergens])]} values={form.allergens} name="allergens" multiple max={8}
        onChange={option => toggle('allergens', option)}/>
      <Choices label="Tag diet" options={[...new Set([...diets, ...form.dietTags])]} values={form.dietTags} name="diet" multiple max={8}
        onChange={option => toggle('dietTags', option)}/>
      <div className="rp-field">
        <label className="rp-field__label" htmlFor="menu-allergen-note">Catatan alergen</label>
        <textarea className="rp-input" id="menu-allergen-note" maxLength={500} value={form.allergenNote ?? ''}
          placeholder="Tulis catatan alergen…" aria-describedby="menu-allergen-count"
          onChange={event => change('allergenNote', event.target.value || null)}/>
        <small id="menu-allergen-count" className="rp-menu-count">{form.allergenNote?.length ?? 0}/500 karakter</small>
      </div>
    </section>
    <section className="op-card rp-menu-stack">
      <h2>Status menu</h2>
      <Choices label="Status" options={['Aktif', 'Nonaktif']} values={[form.isActive ? 'Aktif' : 'Nonaktif']} name="status"
        onChange={option => change('isActive', option === 'Aktif')}/>
    </section>
  </>
}
