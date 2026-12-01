'use client'

import { useId, useState } from 'react'
import Icon from './Icon'

type FaqEntry = readonly [question: string, answer: string]

interface LandingFaqProps {
  items: readonly FaqEntry[]
}

// Accordion beranimasi: panel memakai transisi grid-template-rows 0fr -> 1fr (didukung semua
// browser modern), dan panel tertutup diberi `inert` supaya isinya tidak bisa difokus/dibaca.
export default function LandingFaq({ items }: LandingFaqProps): React.JSX.Element {
  const baseId = useId()
  const [open, setOpen] = useState<ReadonlySet<number>>(() => new Set([0]))

  const toggle = (index: number): void => {
    setOpen((current) => {
      const next = new Set(current)
      if (next.has(index)) next.delete(index)
      else next.add(index)
      return next
    })
  }

  return (
    <div className="faq-list" data-reveal-group>
      {items.map(([question, answer], index) => {
        const isOpen = open.has(index)
        const buttonId = `${baseId}-q${index}`
        const panelId = `${baseId}-a${index}`
        return (
          <div className={`faq-item${isOpen ? ' is-open' : ''}`} key={question}>
            <h3>
              <button
                type="button"
                id={buttonId}
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => toggle(index)}
              >
                {question}
                <span className="faq-toggle" aria-hidden="true">
                  <Icon name="plus" size={18} />
                </span>
              </button>
            </h3>
            <div className="faq-panel" id={panelId} role="region" aria-labelledby={buttonId} inert={!isOpen}>
              <div>
                <p>{answer}</p>
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
