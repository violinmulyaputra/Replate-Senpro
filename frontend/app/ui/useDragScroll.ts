import { useEffect, type RefObject } from 'react'

/**
 * Baris yang bisa digeser horizontal: sentuhan sudah ditangani browser, hook ini menambahkan
 * seret dengan mouse dan scroll roda vertikal yang diubah jadi horizontal. Klik setelah menyeret diabaikan.
 */
export function useDragScroll(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let startX = 0
    let startScroll = 0
    let dragging = false
    let moved = false

    const down = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || event.button !== 0 || el.scrollWidth <= el.clientWidth) return
      dragging = true
      moved = false
      startX = event.clientX
      startScroll = el.scrollLeft
    }
    const move = (event: PointerEvent) => {
      if (!dragging) return
      const dx = event.clientX - startX
      if (!moved && Math.abs(dx) > 5) {
        moved = true
        el.setPointerCapture(event.pointerId)
        el.dataset.dragging = 'true'
      }
      if (moved) el.scrollLeft = startScroll - dx
    }
    const up = () => {
      dragging = false
      delete el.dataset.dragging
    }
    const click = (event: MouseEvent) => {
      if (!moved) return
      event.preventDefault()
      event.stopPropagation()
      moved = false
    }
    const wheel = (event: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return
      const max = el.scrollWidth - el.clientWidth
      const next = Math.min(max, Math.max(0, el.scrollLeft + event.deltaY))
      if (next === el.scrollLeft) return
      event.preventDefault()
      el.scrollLeft = next
    }

    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener('click', click, true)
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      el.removeEventListener('click', click, true)
      el.removeEventListener('wheel', wheel)
    }
  }, [ref])
}
