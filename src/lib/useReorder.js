/* ============================================================
   GymTrack — Hook de reorder por drag & drop (touch + pointer)
   Uso: const { handleRef, dragStyle } = useReorder(index, onReorder)
   ============================================================ */
import { useRef, useCallback } from 'react'

export function useReorder(index, onReorder) {
  const handleRef = useRef(null)
  const state = useRef({
    dragging: false,
    startIndex: index,
    currentY: 0,
    startY: 0,
    el: null,
    placeholder: null,
    items: [],
    longPressTimer: null,
  })

  const getIndex = useCallback(() => {
    if (!state.current.el) return -1
    const parent = state.current.el.closest(".reorder-list")
    if (!parent) return -1
    const children = [...parent.querySelectorAll(".reorder-item")]
    return children.indexOf(state.current.el)
  }, [])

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

    const target = e.currentTarget.closest(".reorder-item")
    if (!target) return
    s.el = target

    // Create placeholder
    s.placeholder = document.createElement("div")
    s.placeholder.className = "reorder-placeholder"
    s.placeholder.style.height = target.offsetHeight + "px"

    // Long-press for touch
    s.longPressTimer = setTimeout(() => {
      startDrag(e)
    }, 300)

    const onMove = (ev) => {
      const dy = Math.abs(ev.clientY - s.startY)
      if (!s.dragging && dy > 8) {
        clearTimeout(s.longPressTimer)
        return
      }
      if (s.dragging) {
        ev.preventDefault()
        const dy = ev.clientY - s.startY
        s.currentY = ev.clientY
        s.el.style.transform = `translateY(${dy}px)`
        s.el.style.zIndex = "10"
        s.el.style.opacity = "0.92"
        s.el.style.boxShadow = "0 8px 24px rgba(0,0,0,0.4)"
        movePlaceholder(ev.clientY)
      }
    }

    const onUp = () => {
      clearTimeout(s.longPressTimer)
      document.removeEventListener("pointermove", onMove)
      document.removeEventListener("pointerup", onUp)
      if (!s.dragging) return
      endDrag()
    }

    document.addEventListener("pointermove", onMove, { passive: false })
    document.addEventListener("pointerup", onUp)

    function startDrag() {
      s.dragging = true
      s.el.classList.add("dragging")
      document.body.style.userSelect = "none"
    }

    function endDrag() {
      s.dragging = false
      s.el.classList.remove("dragging")
      s.el.style.transform = ""
      s.el.style.zIndex = ""
      s.el.style.opacity = ""
      s.el.style.boxShadow = ""
      document.body.style.userSelect = ""

      const parent = s.el.closest(".reorder-list")
      if (parent && s.placeholder && s.placeholder.parentNode) {
        parent.insertBefore(s.el, s.placeholder)
        s.placeholder.remove()
      }
      s.placeholder = null

      // Calculate new index from DOM order
      if (parent) {
        const children = [...parent.querySelectorAll(".reorder-item")]
        const newIndex = children.indexOf(s.el)
        if (newIndex !== -1 && newIndex !== s.startIndex) {
          onReorder(s.startIndex, newIndex)
        }
      }
    }
  }, [index, onReorder, movePlaceholder])

  return { handleRef, onPointerDown }
}
