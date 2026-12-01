import assert from 'node:assert/strict'
import { test } from 'node:test'
import { recommendationDates, watchWibDay } from '../lib/owner-recommendation-date.ts'

function setup(initialTime) {
  let time = Date.parse(initialTime)
  let id = 0
  const tasks = new Map()
  const browser = Object.assign(new EventTarget(), {
    setTimeout(callback, delay) {
      tasks.set(++id, { callback, at: time + delay })
      return id
    },
    clearTimeout(timer) { tasks.delete(timer) },
  })
  const page = Object.assign(new EventTarget(), { visibilityState: 'visible' })
  const dates = []
  const cleanup = watchWibDay(date => dates.push(date), browser, page, () => time)

  return {
    dates, tasks, browser, page, cleanup,
    jumpTo(next) { time = Date.parse(next) },
    fireTimer() {
      const [timer, task] = tasks.entries().next().value
      assert.ok(task.at <= time)
      tasks.delete(timer)
      task.callback()
    },
  }
}

test('midnight WIB advances the default date and archives an unchanged manual selection', () => {
  const clock = setup('2026-12-31T16:59:59.999Z')
  const selected = '2026-12-31'
  assert.deepEqual(recommendationDates(clock.dates.at(-1), ''), { date: '2027-01-01', historical: false })
  assert.equal(recommendationDates(clock.dates.at(-1), selected).historical, false)
  assert.equal([...clock.tasks.values()][0].at, Date.parse('2026-12-31T17:00:00Z'))

  clock.jumpTo('2026-12-31T17:00:00Z')
  clock.fireTimer()
  assert.deepEqual(clock.dates, ['2026-12-31', '2027-01-01'])
  assert.deepEqual(recommendationDates(clock.dates.at(-1), ''), { date: '2027-01-02', historical: false })
  assert.deepEqual(recommendationDates(clock.dates.at(-1), selected), { date: selected, historical: true })
  assert.equal(clock.tasks.size, 1)
  clock.cleanup()
})

test('visible tab and window focus catch up after a suspended timer and clean up on unmount', () => {
  const clock = setup('2026-12-01T16:00:00Z')
  clock.page.visibilityState = 'hidden'
  clock.jumpTo('2026-12-02T02:00:00Z')
  clock.page.dispatchEvent(new Event('visibilitychange'))
  assert.deepEqual(clock.dates, ['2026-12-01'])

  clock.page.visibilityState = 'visible'
  clock.page.dispatchEvent(new Event('visibilitychange'))
  assert.equal(clock.dates.at(-1), '2026-12-02')
  assert.equal([...clock.tasks.values()][0].at, Date.parse('2026-12-02T17:00:00Z'))

  clock.jumpTo('2026-12-03T02:00:00Z')
  clock.browser.dispatchEvent(new Event('focus'))
  assert.equal(clock.dates.at(-1), '2026-12-03')
  assert.equal(clock.tasks.size, 1)

  clock.cleanup()
  clock.jumpTo('2026-12-04T02:00:00Z')
  clock.page.dispatchEvent(new Event('visibilitychange'))
  clock.browser.dispatchEvent(new Event('focus'))
  assert.equal(clock.dates.at(-1), '2026-12-03')
  assert.equal(clock.tasks.size, 0)
})
