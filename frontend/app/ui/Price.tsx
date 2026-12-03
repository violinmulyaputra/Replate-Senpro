import { rupiah } from '../../lib/format'
import Badge from './Badge'
export default function Price({ amount, original }: { amount: number; original?: number }) {
  const discounted = original !== undefined && original > amount && original > 0
  return <span className="rp-price"><strong>{rupiah(amount)}</strong>{discounted && <><Badge tone="discount">−{Math.round((1 - amount / original) * 100)}%</Badge><del>{rupiah(original)}</del></>}</span>
}
