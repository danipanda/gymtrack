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

export default function RestTimer({ duration, onConfirm, onDismiss }) {
  const [remaining, setRemaining] = useState(duration)
  const [elapsed, setElapsed] = useState(false)
  const intervalRef = useRef(null)
  const startRef = useRef(Date.now())

  useEffect(() => {
    startRef.current = Date.now()
    setRemaining(duration)
    setElapsed(false)
  }, [duration])

  useEffect(() => {
    if (elapsed) return
    intervalRef.current = setInterval(() => {
      const sec = Math.floor((Date.now() - startRef.current) / 1000)
      const left = Math.max(0, duration - sec)
      setRemaining(left)
      if (left <= 0) {
        clearInterval(intervalRef.current)
        setElapsed(true)
        playBeep()
      }
    }, 250)
    return () => clearInterval(intervalRef.current)
  }, [duration, elapsed])

  function adjust(delta) {
    const newDur = Math.max(15, duration + delta)
    const elapsedSec = Math.floor((Date.now() - startRef.current) / 1000)
    onConfirm(newDur)
    startRef.current = Date.now() - (elapsedSec * 1000)
  }

  const mins = Math.floor(remaining / 60)
  const secs = remaining % 60
  const pct = duration > 0 ? (remaining / duration) * 100 : 0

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
