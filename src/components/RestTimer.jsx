import { useEffect, useRef, useState } from 'react'
import Modal from './Modal'

let _audioCtx = null
function playBeep() {
  try {
    if (!_audioCtx) _audioCtx = new (window.AudioContext || window.webkitAudioContext)()
    if (_audioCtx.state === "suspended") _audioCtx.resume()
    const osc = _audioCtx.createOscillator()
    const gain = _audioCtx.createGain()
    osc.connect(gain)
    gain.connect(_audioCtx.destination)
    osc.frequency.value = 880
    osc.type = "sine"
    gain.gain.value = 0.3
    osc.start()
    gain.gain.exponentialRampToValueAtTime(0.001, _audioCtx.currentTime + 0.5)
    osc.stop(_audioCtx.currentTime + 0.5)
  } catch { /* sin audio */ }
}

/* Cada descanso nuevo se monta con otra `key`; ±15 s mueve la hora de fin. */
export default function RestTimer({ duration, onDismiss }) {
  const [remaining, setRemaining] = useState(duration)
  const [elapsed, setElapsed] = useState(false)
  const [total, setTotal] = useState(duration)
  const finRef = useRef(null)
  if (finRef.current === null) finRef.current = Date.now() + duration * 1000

  useEffect(() => {
    if (elapsed) return
    const id = setInterval(() => {
      const left = segundosRestantes()
      setRemaining(left)
      if (left <= 0) {
        clearInterval(id)
        setElapsed(true)
        playBeep()
      }
    }, 250)
    return () => clearInterval(id)
  }, [elapsed])

  function segundosRestantes() {
    return Math.max(0, Math.ceil((finRef.current - Date.now()) / 1000))
  }

  function adjust(delta) {
    if (elapsed && delta < 0) return
    finRef.current = Math.max(Date.now(), finRef.current) + delta * 1000
    const left = segundosRestantes()
    setRemaining(left)
    setTotal(t => Math.max(left, t + delta))
    if (left > 0) setElapsed(false)
  }

  const mins = Math.floor(remaining / 60)
  const secs = remaining % 60
  const pct = total > 0 ? (remaining / total) * 100 : 0

  return (
    <Modal open onClose={onDismiss}>
      <div className="timer-modal">
        <h3>{elapsed ? "¡Tiempo!" : "Descanso"}</h3>
        <div className="timer-row">
          <div className="timer-clock">
            {String(mins).padStart(2, "0")}:{String(secs).padStart(2, "0")}
          </div>
          <div className="timer-adj">
            <button className="btn btn-ghost btn-sm" onClick={() => adjust(-15)}>-15</button>
            <button className="btn btn-ghost btn-sm" onClick={() => adjust(15)}>+15</button>
          </div>
        </div>
        <div className="timer-bar-bg">
          <div className={"timer-bar" + (elapsed ? " done" : "")} style={{ width: pct + "%" }} />
        </div>
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={onDismiss}>Omitir</button>
          {elapsed && <button className="btn btn-primary" onClick={onDismiss}>Continuar</button>}
        </div>
      </div>
    </Modal>
  )
}
