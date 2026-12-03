import Icon from '../../../ui/Icon'

/** Pilihan berbentuk chip (radio/checkbox asli tetap ada untuk keyboard dan pembaca layar). */
export default function MenuChoices({ label, options, values, name, multiple, max, labelOf, onChange }: {
  label: string; options: string[]; values: string[]; name: string; multiple?: boolean; max?: number
  labelOf?: (option: string) => string; onChange: (value: string) => void
}) {
  return <fieldset className="mf-choices">
    <legend>{label}</legend>
    <div>{options.map(option => {
      const checked = values.includes(option)
      return <label className={`mf-chip${checked ? ' is-checked' : ''}`} key={option}>
        <input type={multiple ? 'checkbox' : 'radio'} name={name} value={option} checked={checked}
          disabled={max !== undefined && values.length >= max && !checked} onChange={() => onChange(option)}/>
        {checked && <Icon name="check" size={16}/>}{labelOf ? labelOf(option) : option}
      </label>
    })}</div>
  </fieldset>
}
