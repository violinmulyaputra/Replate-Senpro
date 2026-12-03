import test from 'node:test'
import assert from 'node:assert/strict'
import { pickupWindowLabel } from '../lib/pickup-window.ts'

test('formats a same-day pickup window as one date and a time range', () => {
  const label = pickupWindowLabel('2026-12-04T14:49:00Z', '2026-12-04T16:00:00Z')
  assert.equal(label.date, '4 Des 2026')
  assert.equal(label.time, '21.49–23.00 WIB')
})

test('shows both dates when the pickup window spans several days', () => {
  const label = pickupWindowLabel('2026-12-03T14:01:00Z', '2026-12-17T13:51:00Z')
  assert.equal(label.date, '3–17 Des 2026')
  assert.equal(label.time, 'Mulai 21.01, berakhir 20.51 WIB')
  assert.equal(label.text, '3 Des 2026, 21.01 – 17 Des 2026, 20.51 WIB')
})

test('uses the WIB calendar day, not UTC, to decide whether the window is one day', () => {
  const label = pickupWindowLabel('2026-12-03T18:00:00Z', '2026-12-03T19:00:00Z')
  assert.equal(label.date, '4 Des 2026')
  assert.equal(label.time, '01.00–02.00 WIB')
})

test('keeps both months when the window crosses a month boundary', () => {
  assert.equal(pickupWindowLabel('2026-11-30T10:00:00Z', '2026-12-02T10:00:00Z').date, '30 Nov 2026 – 2 Des 2026')
})
