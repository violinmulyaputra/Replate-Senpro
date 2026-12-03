import EmptyState, { type EmptyStateProps } from '../ui/EmptyState'

/** Status kosong di halaman customer: EmptyState dengan ukuran blok sedang. */
export default function CustomerState(props: Omit<EmptyStateProps, 'size'>) {
  return <EmptyState {...props} size="section" />
}
