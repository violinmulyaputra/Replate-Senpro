const paths = {
  home: 'M3 10 12 3l9 7v11h-6v-7H9v7H3z',
  receipt: 'M5 3h14v18l-3-2-4 2-4-2-3 2z M8 8h8m-8 4h6',
  bag: 'M4 7h16l1 14H3z M8 9V7a4 4 0 0 1 8 0v2',
  user: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M3 21a9 9 0 0 1 18 0',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 6 6',
  store: 'M3 9l2-6h14l2 6-2 3-4-2-3 2-3-2-4 2z M5 13v8h14v-8',
  eye: 'M2 12q10-15 20 0-10 15-20 0z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  'eye-off': 'm3 3 18 18 M9 6q7-3 13 6l-3 4 M5 8l-3 4q7 10 15 6',
  lock: 'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
  'alert-circle': 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M12 7v6m0 3h.01',
  'check-circle': 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M7 12l3 3 7-7',
  'chevron-right': 'm9 5 7 7-7 7', plus: 'M12 4v16M4 12h16', minus: 'M4 12h16',
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  utensils: 'M3 3v6q3 4 6 0V3 M6 3v18 M19 3q-6 4-5 11h5m0-11v18',
  box: 'm3 7 9-5 9 5v10l-9 5-9-5z m0 0 9 5 9-5m-9 5v10M7 5l9 5',
  history: 'M3 11a9 9 0 1 1 2 7 M3 4v7h7m2-5v6l4 2',
  chart: 'M3 20v-5m5 5v-8m5 8v-5m5 5V9 M2 11l7-7 5 5 7-7',
  settings: 'm9 3 1-1h4l1 3 3 1 3 1-1 4 1 4-3 2-3 1-1 3h-4l-1-3-4-1-2-3 1-3-1-4 3-2z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  logout: 'M10 3H4v18h6m-2-9h13m-5-5 5 5-5 5', x: 'm5 5 14 14M19 5 5 19',
  menu: 'M3 5h18M3 12h18M3 19h18', loading: 'M21 12a9 9 0 1 1-9-9',
  share: 'M18 8a3 3 0 1 0-3-3 3 3 0 0 0 3 3 M6 15a3 3 0 1 0-3-3 3 3 0 0 0 3 3 M18 22a3 3 0 1 0-3-3 3 3 0 0 0 3 3 M8.6 13.5l6.8 4 M15.4 6.5l-6.8 4',
  check: 'm4 12 5 5L20 6', clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M12 6v6l4 2',
  wallet: 'M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h12v3 M16 13.5h.01',
  leaf: 'M5 19C5 9 11 4 20 4c0 9-5 15-15 15z M5 19l8-8',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M12 11v5m0-8h.01',
  'arrow-right': 'M5 12h14m-6-6 6 6-6 6',
  'arrow-up-right': 'M7 17 17 7M8 7h9v9',
}
export type IconName = keyof typeof paths
export default function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>
}
