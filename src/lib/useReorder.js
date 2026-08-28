/* ============================================================
   GymTrack — Hook de reorder por drag & drop (touch + mouse)
   Desktop: arrastre inmediato. Touch: long-press 250 ms.
   ============================================================ */
import { useRef, useCallback } from 'react'

export function useReorder(index, onReorder) {
  const state = useRef({
    dragging: false,
    startIndex: -1,
    startY: 0,
    el: null,
    placeholder: null,
    longPressTimer: null,
    pointerId: null,
  })

  const movePlaceholder = useCallback((y) => {
    const s = state.current
    if (!s.placeholder || !s.el) return
    const parent = s.el.closest(".reorder-list")
    if (!parent) return
    const siblings = [...parent.querySelectorAll(".reorder-item:not(.dragging)")]
    let insertBefore = null
    for (const child of siblings) {
      const rect = child.getBoundingClientRect()
      const mid = rect.top + rect.height / 2
      if (y < mid) { insertBefore = child; break }
    }
    if (insertBefore) {
      parent.insertBefore(s.placeholder, insertBefore)
    } else {
      parent.appendChild(s.placeholder)
    }
  }, [])

  const onPointerDown = useCallback((e) => {
    if (e.button && e.button !== 0) return
    const s = state.current
    s.startY = e.clientY
    s.startIndex = index
    s.dragging = false
    s.pointerId = e.pointerId

    const target = e.currentTarget.closest(".reorder-item")
    if (!target) return
    s.el = target

    s.placeholder = document.createElement("div")
    s.placeholder.className = "reorder-placeholder"
    s.placeholder.style.height = target.offsetHeight + "px"

    const isTouch = e.pointerType === "touch" || e.pointerType === "pen"

    const startDrag = () => {
      if (s.dragging || !s.el) return
      s.dragging = true
      s.el.classList.add("dragging")
      s.el.style.willChange = "transform"
      document.body.style.userSelect = "none"
      try { e.currentTarget.setPointerCapture(e.pointerId) } catch {}
    }

    if (isTouch) {
      s.longPressTimer = setTimeout(startDrag, 250)
    }

    const onMove = (ev) => {
      const dy = ev.clientY - s.startY
      const ady = Math.abs(dy)
      if (!s.dragging) {
        if (isTouch) {
          if (ady > 10) {
            clearTimeout(s.longPressTimer)
            return
          }
          return
        }
        // mouse / pen-not-touch: inicio inmediato al superar umbral
        if (ady > 8) {
          clearTimeout(s.longPressTimer)
          startDrag()
        } else {
          return
        }
      }
      if (s.dragging) {
        ev.preventDefault()
        s.el.style.transform = `translateY(${dy}px)`
        movePlaceholder(ev.clientY)
      }
    }

    const cleanup = () => {
      clearTimeout(s.longPressTimer)
      document.removeEventListener("pointermove", onMove)
      document.removeEventListener("pointerup", onUp)
      document.removeEventListener("pointercancel", onUp)
      try { e.currentTarget.releasePointerCapture(e.pointerId) } catch {}
    }

    const onUp = () => {
      cleanup()
      if (!s.dragging) {
        s.placeholder = null
        s.el = null
        return
      }
      s.dragging = false
      if (s.el) {
        s.el.classList.remove("dragging")
        s.el.style.transform = ""
        s.el.style.willChange = ""
      }
      document.body.style.userSelect = ""

      const parent = s.el?.closest(".reorder-list")
      const ph = s.placeholder
      const el = s.el
      s.placeholder = null
      s.el = null

      if (parent && ph?.parentNode) {
        parent.insertBefore(el, ph)
        ph.remove()
      } else if (ph?.parentNode) {
        ph.remove()
      }

      if (parent && el) {
        const children = [...parent.querySelectorAll(".reorder-item")]
        const newIndex = children.indexOf(el)
        if (newIndex !== -1 && newIndex !== s.startIndex) {
          onReorder(s.startIndex, newIndex)
        }
      }
    }

    document.addEventListener("pointermove", onMove, { passive: false })
    document.addEventListener("pointerup", onUp)
    document.addEventListener("pointercancel", onUp)
  }, [index, onReorder, movePlaceholder])

  return { onPointerDown }
}
