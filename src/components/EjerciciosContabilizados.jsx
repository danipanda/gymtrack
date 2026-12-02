import Modal from './Modal'
import { escapeHtml, formatFecha, formatNum, parteById } from '../lib/util'

/* Modal con la lista de ejercicios que se han contado para una parte corporal */
export default function EjerciciosContabilizados({ parte, items, periodo, objetivo, onClose }) {
  if (!parte) return null
  const p = parteById(parte)
  const lista = items || []
  const totalSeries = lista.reduce((a, it) => a + it.series, 0)

  return (
    <Modal open onClose={onClose}>
      <h3>{p.icono} {escapeHtml(p.nombre)}</h3>
      <p className="modal-sub">
        {periodo} — <b>{totalSeries}</b> series{objetivo ? <> de <b>{objetivo}</b> recomendadas</> : null}
      </p>
      {lista.length ? (
        <div className="contab-list">
          {lista.map((it, i) => (
            <div key={i} className="contab-row">
              <div>
                <div style={{ fontWeight: 600 }}>{escapeHtml(it.nombre)}</div>
                <div className="muted">{formatFecha(it.fecha)}</div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div><b>{it.series}</b> series</div>
                <div className="muted">{formatNum(it.volumen)} {it.tipo === "cardio" ? "min" : "kg"}</div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="empty">No hay ejercicios contabilizados en este periodo.</div>
      )}
      <div className="modal-actions">
        <button className="btn btn-ghost" onClick={onClose}>Cerrar</button>
      </div>
    </Modal>
  )
}
