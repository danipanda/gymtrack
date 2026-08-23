import { useEffect, useRef, useState, useCallback } from 'react'

function playBeep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.frequency.value = 880
    osc.type = "sine"
    gain.gain.value = 0.3
    osc.start()
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5)
    osc.stop(ctx.currentTime + 0.5)
  } catch { /* sin audio */ }
}

export default function RestTimer({ duration, onDone, onAdjust, onDismiss }) {
  const [remaining, setRemaining] = useState(duration)
  const intervalRef = useRef(null)
  const startTimeRef = useRef(Date.now())
  const pausedRef = useRef(false)

  useEffect(() => {
    startTimeRef.current = Date.now()
    setRemaining(duration)
  }, [duration])

  useEffect(() => {
    if (remaining <= 0) {
      playBeep()
      onDone?.()
      return
    }
    intervalRef.current = setInterval(() => {
      if (pausedRef.current) return
      const elapsed = Math.floor((Date.now() - startTimeRef.current) / 1000)
      const left = Math.max(0, duration - elapsed)
      setRemaining(left)
      if (left <= 0) {
        clearInterval(intervalRef.current)
      }
    }, 200)
    return () => clearInterval(intervalRef.current)
  }, [duration, onDone])

  function adjust(delta) {
    onAdjust(delta)
  }

  const pct = duration > 0 ? (remaining / duration) * 100 : 0
  const mins = Math.floor(remaining / 60)
  const secs = remaining % 60
  const finished = remaining <= 0

  return (
    <div className={"rest-timer" + (finished ? " finished" : "")}>
      <div className="rest-timer__top">
        <span className="rest-timer__label">{finished ? "¡Tiempo!" : "Descanso"}</span>
        <div className="rest-timer__btns">
          <button className="rest-timer__adj" onClick={() => adjust(-15)}>-15s</button>
          <button className="rest-timer__adj" onClick={() => adjust(15)}>+15s</button>
          <button className="rest-timer__dismiss" onClick={onDismiss}>✕</button>
        </div>
      </div>
      <div className="rest-timer__time">
        {String(mins).padStart(2, "0")}:{String(secs).padStart(2, "0")}
      </div>
      <div className="rest-timer__bar-bg">
        <div className="rest-timer__bar" style={{ width: pct + "%" }} />
      </div>
    </div>
  )
}
