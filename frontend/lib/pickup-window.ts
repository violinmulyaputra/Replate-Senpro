/* Jadwal pickup untuk tampilan (zona WIB). Tanpa import lain agar bisa diuji langsung dengan node --test. */
const WIB = 'Asia/Jakarta'
const wibTime = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: WIB })
const wibDate = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: WIB })
const wibDayKey = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: WIB })
const wibMonthYear = new Intl.DateTimeFormat('id-ID', { month: 'short', year: 'numeric', timeZone: WIB })
const wibDay = new Intl.DateTimeFormat('id-ID', { day: 'numeric', timeZone: WIB })

export type PickupWindowLabel = { date: string; time: string; text: string }

/**
 * Jadwal pickup untuk tampilan. Satu hari: "3 Des 2026" + "21.49–23.00 WIB".
 * Lebih dari satu hari: "3–17 Des 2026" + "Mulai 21.01, berakhir 20.51 WIB", agar jam selesai tidak terbaca lebih awal.
 */
export function pickupWindowLabel(startValue: string, endValue: string): PickupWindowLabel {
  const start = new Date(startValue)
  const end = new Date(endValue)
  const startTime = wibTime.format(start)
  const endTime = wibTime.format(end)
  if (wibDayKey.format(start) === wibDayKey.format(end)) {
    const date = wibDate.format(start)
    const time = `${startTime}–${endTime} WIB`
    return { date, time, text: `${date} · ${time}` }
  }
  const sameMonth = wibMonthYear.format(start) === wibMonthYear.format(end)
  const date = sameMonth
    ? `${wibDay.format(start)}–${wibDate.format(end)}`
    : `${wibDate.format(start)} – ${wibDate.format(end)}`
  const time = `Mulai ${startTime}, berakhir ${endTime} WIB`
  return { date, time, text: `${wibDate.format(start)}, ${startTime} – ${wibDate.format(end)}, ${endTime} WIB` }
}
