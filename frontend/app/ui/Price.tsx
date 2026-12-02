const currency = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })
export default function Price({ amount, original }: { amount: number; original?: number }) {
  const discounted = original !== undefined && original > amount && original > 0
  return <span className="rp-price"><strong>{currency.format(amount)}</strong>{discounted && <><b>−{Math.round((1 - amount / original) * 100)}%</b><del>{currency.format(original)}</del></>}</span>
}
