'use client'

import { useRef, useState } from 'react'
import { joinCode, normalizeCode, parsePastedCode } from '../../lib/pickup-code.mjs'
import './code-input.css'

export default function CodeInput({ onChange, disabled }: { onChange: (value: string) => void; disabled?: boolean }) {
  const [groups, setGroups] = useState(['', '', ''])
  const inputs = useRef<(HTMLInputElement | null)[]>([])
  function update(next: string[]) { setGroups(next); onChange(joinCode(next)) }
  return <div className="code-input" role="group" aria-label="Kode pickup" aria-describedby="pickup-help">
    {groups.map((group, index) => <input key={index} ref={element => { inputs.current[index] = element }}
      aria-label={`Karakter ${index * 4 + 1}–${index * 4 + 4}`} value={group} disabled={disabled}
      placeholder="····" required pattern="[A-F0-9]{4}" minLength={4} maxLength={4} autoComplete="off" spellCheck={false}
      onChange={event => {
        const value = normalizeCode(event.target.value).slice(0, 4)
        const next = [...groups]; next[index] = value; update(next)
        if (value.length === 4 && group.length < 4) inputs.current[index + 1]?.focus()
      }}
      onKeyDown={event => { if (event.key === 'Backspace' && !group && index > 0) { event.preventDefault(); inputs.current[index - 1]?.focus() } }}
      onPaste={event => { const value = parsePastedCode(event.clipboardData.getData('text')); if (value) { event.preventDefault(); update(value); inputs.current[2]?.focus() } }} />)}
  </div>
}
