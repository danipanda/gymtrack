import { useRef, useState } from 'react'
import { num } from '../lib/util'
import RpeModal from './RpeModal'

const RPE_W = 150
const DEL_W = 90

export default function Srow({
  itemId, idx, ser, cardio,
  prevPeso, prevReps, best1RM,
  onInput, onRpe, onRemove
}) {
  const contentRef = useRef(null)
  const drag = useRef({ startX: 0, startY: 0, current: 0, dragging: false })
  const [showRpe, setShowRpe] = useState(false)

  const prevPesoRaw = num(prevPeso)
  const prevRepsRaw = num(prevReps)
  const defPeso = (ser.peso === "" || ser.peso == null) && prevPesoRaw > 0 ? prevPesoRaw : ""
  const defReps = (ser.reps === "" || ser.reps == null) && prevRepsRaw > 0 ? prevRepsRaw : ""
  const displayPeso = (ser.peso === "" || ser.peso == null) ? defPeso : ser.peso
  const displayReps = (ser.reps === "" || ser.reps == null) ? defReps : ser.reps
  const rpeVal = num(ser.rpe)
  const done = rpeVal >= 5
  const prevText = prevPesoRaw > 0 ? num(prevPesoRaw).toLocaleString("es-ES", { maximumFractionDigits: 1 }) : ""

  const repTarget = num(displayReps)
  const suggestedPeso = !cardio && best1RM > 0 && repTarget > 0
    ? (repTarget >= 8 && repTarget <= 12
        ? Math.round(best1RM * 0.7 * 2) / 2
        : repTarget < 8
          ? Math.round(best1RM * 0.8 * 2) / 2
          : 0)
    : 0

  function isDesktop() {
    return window.matchMedia("(min-width: 721px)").matches
  }

  function onFocus(campo) {
    const def = campo === "peso" ? defPeso : defReps
    const disp = campo === "peso" ? displayPeso : displayReps
    if (def !== "" && String(disp) === String(def)) {
      onInput(itemId, idx, campo, "")
    }
  }

  function onBlur(campo) {
    const def = campo === "peso" ? defPeso : defReps
    const val = campo === "peso" ? displayPeso : displayReps
    if (val === "" && def !== "") {
      onInput(itemId, idx, campo, def)
    }
  }

  function onTouchStart(e) {
    if (isDesktop()) return
    drag.current.startX = e.touches[0].clientX
    drag.current.startY = e.touches[0].clientY
    drag.current.dragging = false
  }

  function onTouchMove(e) {
    if (isDesktop() || !contentRef.current) return
    const dx = e.touches[0].clientX - drag.current.startX
    const dy = e.touches[0].clientY - drag.current.startY
    if (!drag.current.dragging && Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 8) {
      drag.current.dragging = true
      contentRef.current.style.transition = "none"
    }
    if (drag.current.dragging) {
      e.preventDefault()
      let t = drag.current.current + dx
      if (t > RPE_W) t = RPE_W
      if (t < -DEL_W) t = -DEL_W
      contentRef.current.style.transform = `translateX(${t}px)`
    }
  }

  function onTouchEnd(e) {
    if (isDesktop() || !contentRef.current) return
    const dx = (e.changedTouches[0]?.clientX ?? drag.current.startX) - drag.current.startX
    if (!drag.current.dragging) {
      const enPanel = e.target.closest && e.target.closest(".srow-rpe, .srow-del")
      if (Math.abs(dx) < 10 && drag.current.current !== 0 && !enPanel) {
        contentRef.current.style.transform = "translateX(0)"
        drag.current.current = 0
      }
      return
    }
    const t = drag.current.current + dx
    contentRef.current.style.transition = ""
    let target = 0
    if (t > 70) target = RPE_W
    else if (t < -70) target = -DEL_W
    contentRef.current.style.transform = `translateX(${target}px)`
    drag.current.current = target
  }

  function selectRpe(v) {
    setShowRpe(false)
    onRpe(itemId, idx, String(v))
  }

  return (
    <>
      <div className={"srow" + (done ? " done" : "")} onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
        {!done && <div className="srow-reveal srow-rpe">
          <button type="button" className="rpe-swipe-btn" onClick={() => setShowRpe(true)}>RPE</button>
        </div>}
        <div className="srow-reveal srow-del">
          <button type="button" className="srow-del-btn" onClick={() => onRemove(itemId, idx)}>🗑</button>
        </div>
        <div className="srow-content" ref={contentRef}>
          <span className="srow-num">{idx + 1}{prevText ? <span className="rec-peso">↑{prevText}</span> : ""}</span>
          <label className="srow-in">
            <input
              type="number" min="0" step="0.5" value={displayPeso} placeholder="0"
              onFocus={() => onFocus("peso")}
              onChange={(e) => onInput(itemId, idx, "peso", e.target.value)}
              onBlur={() => onBlur("peso")}
            />
            <span className="srow-unit">{cardio ? "⏱" : "kg"}</span>
          </label>
          {suggestedPeso > 0 && (ser.peso === "" || ser.peso == null) && (
            <span className="srow-hint-btn" title={`Sugerencia: ${repTarget}×@${suggestedPeso}kg`}>
              💡{suggestedPeso}
            </span>
          )}
          <label className="srow-in">
            <input
              type="number" min="0" step="1" value={displayReps} placeholder="0"
              onFocus={() => onFocus("reps")}
              onChange={(e) => onInput(itemId, idx, "reps", e.target.value)}
              onBlur={() => onBlur("reps")}
            />
            <span className="srow-unit">reps</span>
          </label>
          {done && <span className="srow-rpe-badge">{rpeVal}</span>}
          <span className="srow-desktop">
            {!done && (
              <button
                type="button"
                className="rpe-desktop-btn"
                onClick={() => setShowRpe(true)}
              >
                RPE
              </button>
            )}
            <button type="button" className="btn btn-danger btn-sm" onClick={() => onRemove(itemId, idx)}>✕</button>
          </span>
        </div>
      </div>
      <RpeModal
        open={showRpe}
        value={rpeVal || null}
        onSelect={selectRpe}
        onClose={() => setShowRpe(false)}
      />
    </>
  )
}
