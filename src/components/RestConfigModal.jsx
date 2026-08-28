import { useState } from 'react'
import Modal from './Modal'

export default function RestConfigModal({ open, value, onConfirm, onClose }) {
  const [secs, setSecs] = useState(value)

  if (open && secs !== value) setSecs(value)

  function adjust(delta) {
    setSecs(s => Math.max(15, Math.min(600, s + delta)))
  }

  const mins = Math.floor(secs / 60)
  const s = secs % 60

  return (
    <Modal open={open} onClose={onClose}>
      <div className="timer-modal">
        <h3>🕐 Tiempo de descanso</h3>
        <p className="modal-sub">Descanso entre series para este ejercicio.</p>
        <div className="timer-row">
          <div className="timer-clock">
            {String(mins).padStart(2, "0")}:{String(s).padStart(2, "0")}
          </div>
          <div className="timer-adj">
            <button className="btn btn-ghost btn-sm" onClick={() => adjust(-15)}>-15</button>
            <button className="btn btn-ghost btn-sm" onClick={() => adjust(15)}>+15</button>
          </div>
        </div>
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="btn btn-primary" onClick={() => { onConfirm(secs); onClose() }}>Guardar</button>
        </div>
      </div>
    </Modal>
  )
}
