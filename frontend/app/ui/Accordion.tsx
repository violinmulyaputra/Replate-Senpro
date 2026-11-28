import type { ReactNode } from 'react'
import Icon from './Icon'

export default function Accordion({ question, children, open }: { question: string; children: ReactNode; open?: boolean }) {
  return <details className="rp-accordion" open={open}><summary>{question}<Icon name="plus"/><Icon name="minus"/></summary><div>{children}</div></details>
}
