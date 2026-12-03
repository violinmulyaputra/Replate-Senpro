import Link from 'next/link'
import Icon from '../../ui/Icon'
import OwnerState from '../OwnerState'
import StateBlock from '../../ui/StateBlock'

export function MenuEmpty({ title, text, href, action }: { title: string; text?: string; href: string; action: string }) {
  return <OwnerState icon="utensils" title={title} text={text}
    action={<Link className="rp-pill" href={href}>{action}<Icon name="arrow-right" size={16} /></Link>} />
}

export function MenuLoading({ children }: { children: string }) {
  return <StateBlock variant="loading" title={children} />
}
