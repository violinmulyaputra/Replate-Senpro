import EmptyState, { type EmptyStateProps } from '../ui/EmptyState'

type OwnerStateProps = Omit<EmptyStateProps, 'size' | 'className'> & {
  /** Di bawah filter/konten lain: tinggi ringkas, bukan setinggi layar. */
  compact?: boolean
}

/** Status kosong di halaman owner: EmptyState dengan ukuran bawaan setinggi layar. */
export default function OwnerState({ compact, ...props }: OwnerStateProps) {
  return <EmptyState {...props} size={compact ? 'compact' : 'fill'} />
}
