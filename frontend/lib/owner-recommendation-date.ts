const dayMs = 86_400_000
const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta', dateStyle: 'short' })

export function wibToday(now = Date.now()) {
  return calendar.format(now)
}

export function recommendationDates(today: string, selected: string) {
  const date = selected || new Date(Date.parse(today) + dayMs).toISOString().slice(0, 10)
  return { date, historical: date < today }
}

export function watchWibDay(
  onChange: (today: string) => void,
  browser: Pick<Window, 'setTimeout' | 'clearTimeout' | 'addEventListener' | 'removeEventListener'> = window,
  page: Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'> = document,
  now = Date.now,
) {
  let timer = 0

  function sync() {
    browser.clearTimeout(timer)
    const time = now()
    const today = wibToday(time)
    const nextMidnight = Date.parse(`${today}T00:00:00+07:00`) + dayMs
    timer = browser.setTimeout(sync, nextMidnight - time)
    onChange(today)
  }

  function onVisibility() {
    if (page.visibilityState === 'visible') sync()
  }

  browser.addEventListener('focus', sync)
  page.addEventListener('visibilitychange', onVisibility)
  sync()
  return () => {
    browser.clearTimeout(timer)
    browser.removeEventListener('focus', sync)
    page.removeEventListener('visibilitychange', onVisibility)
  }
}
