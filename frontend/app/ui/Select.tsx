'use client'

import { useId, useRef, useState, type ReactNode, type KeyboardEvent } from 'react'
import Icon from './Icon'
import './select.css'

type Props = { id?: string; label: string; hideLabel?: boolean; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void; icon?: ReactNode; placeholder?: string; disabled?: boolean; name?: string; required?: boolean }

export default function Select({ id, label, hideLabel, value, options, onChange, icon, placeholder, disabled, name, required }: Props) {
  const generated = useId()
  const base = id || generated
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const selected = options.findIndex(option => option.value === value)
  function show() { setActive(Math.max(0, selected)); setOpen(true); requestAnimationFrame(() => list.current?.focus()) }
  function choose(index: number) { if (options[index]) onChange(options[index].value); setOpen(false); trigger.current?.focus() }
  function key(event: KeyboardEvent) {
    if (event.key === 'Escape' && open) { event.preventDefault(); setOpen(false); trigger.current?.focus(); return }
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault()
      if (!open) { show(); return }
      setActive(current => event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 : (current + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length)
    } else if (open && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); choose(active) }
  }
  return <div className="rp-select" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false) }} onKeyDown={key}>
    <span id={`${base}-label`} className={hideLabel ? 'rp-select__sr' : undefined}>{label}</span>
    {name && <input type="hidden" name={name} value={value} />}
    <button ref={trigger} id={base} type="button" disabled={disabled} aria-haspopup="listbox" aria-expanded={open} aria-labelledby={`${base}-label ${base}-value`} aria-controls={`${base}-list`} onClick={() => open ? setOpen(false) : show()}>
      {icon}<span id={`${base}-value`}>{options[selected]?.label || placeholder || label}</span><span className="rp-select__chevron" aria-hidden="true"><Icon name="chevron-down" size={16} /></span>
    </button>
    {open && <><div className="rp-select__outside" onMouseDown={() => setOpen(false)} /><div ref={list} tabIndex={-1} aria-activedescendant={`${base}-option-${active}`} id={`${base}-list`} className="rp-select__list" role="listbox" aria-required={required || undefined} aria-labelledby={`${base}-label`}>{options.map((option, index) => <div id={`${base}-option-${index}`} key={option.value} role="option" aria-selected={option.value === value} className={active === index ? 'is-active' : undefined} onMouseDown={event => event.preventDefault()} onClick={() => choose(index)}>{option.label}</div>)}</div></>}
  </div>
}
