import Modal from './Modal'

const RPE_VALUES = [5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10]

function rpeLabel(v) {
  if (v <= 5) return "Fácil"
  if (v <= 6) return "Algo difícil"
  if (v <= 7) return "Difícil"
  if (v <= 8) return "Muy difícil"
  if (v <= 9) return "Casi al fallo"
  return "Al fallo"
}

export default function RpeModal({ open, value, onSelect, onClose }) {
  return (
    <Modal open={open} onClose={onClose}>
      <h3>💪 Selecciona RPE</h3>
      <p className="modal-sub">Esfuerzo percibido de esta serie (5–10).</p>
      <div className="rpe-grid">
        {RPE_VALUES.map(v => (
          <button
            key={v}
            className={"rpe-btn" + (value === v ? " active" : "")}
            onClick={() => { onSelect(v); onClose() }}
          >
            <span className="rpe-btn__num">{v}</span>
            <span className="rpe-btn__label">{rpeLabel(v)}</span>
          </button>
        ))}
      </div>
      <div className="modal-actions">
        <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
      </div>
    </Modal>
  )
}
