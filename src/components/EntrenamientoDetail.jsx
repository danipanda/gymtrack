import { useEffect, useState } from 'react'
import Modal from './Modal'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import { escapeHtml, formatFecha, formatNum, num } from '../lib/util'
import { rutinaDesdeEntrenamiento, statsEntrenamientoEjercicio } from '../lib/store'
import { downloadCSV, filasCSV } from '../lib/csv'

/* Modal de detalle de un entrenamiento (usado en Calendario e Historial) */
export default function EntrenamientoDetail({ ent, onClose }) {
  const { data, deleteEntrenamiento, saveRutina } = useData()
  const toast = useToast()
  const [plantilla, setPlantilla] = useState(null) // nombre en edición o null

  useEffect(() => { setPlantilla(null) }, [ent?.id])

  if (!ent) return null

  function guardarPlantilla() {
    const nombre = (plantilla || "").trim()
    if (!nombre) { toast("Escribe un nombre para la plantilla."); return }
    if (data.rutinas.some(r => r.nombre.trim().toLowerCase() === nombre.toLowerCase())) {
      toast("Ya existe una rutina con ese nombre."); return
    }
    const { items, omitidos } = rutinaDesdeEntrenamiento(ent, data.ejercicios)
    if (!items.length) { toast("Ningún ejercicio de esta sesión está en tu catálogo."); return }
    saveRutina({ nombre, items })
    setPlantilla(null)
    toast(omitidos.length
      ? `Plantilla "${nombre}" guardada ✓ (omitidos: ${omitidos.join(", ")})`
      : `Plantilla "${nombre}" guardada ✓`)
  }

  const seriesTot = ent.ejercicios.reduce((a, ex) => a + ex.series.length, 0)
  const volumen = ent.ejercicios.reduce((a, ex) => a + ex.series.reduce((x, s) => x + num(s.peso) * num(s.reps), 0), 0)
  const allCardio = ent.ejercicios.length > 0 && ent.ejercicios.every(x => x.tipo === "cardio")

  function exportar() {
    const nombre = (ent.nombre || "sesion").replace(/[^\wáéíóúñ\- ]/gi, "").replace(/\s+/g, "_")
    downloadCSV(`entrenamiento_${ent.fecha}_${nombre}.csv`, filasCSV(ent))
    toast("CSV descargado ✓")
  }

  function eliminar() {
    if (confirm("¿Eliminar este entrenamiento? Esta acción no se puede deshacer.")) {
      deleteEntrenamiento(ent.id)
      onClose()
      toast("Entrenamiento eliminado.")
    }
  }

  return (
    <Modal open onClose={onClose}>
      <h3>{escapeHtml(ent.nombre) || "Entrenamiento"} — {formatFecha(ent.fecha)}</h3>
      <p className="modal-sub">
        {ent.ejercicios.length} ejercicios • {seriesTot} series • {formatNum(volumen)} {allCardio ? "min" : "kg"}
        {ent.estrellas?.length ? (
          <><br /><span className="star">⭐ {ent.estrellas.map(s => `${escapeHtml(s.nombre)} (${escapeHtml(s.tipo)})`).join(", ")}</span></>
        ) : ""}
      </p>

      {ent.foto ? <img className="photo-preview" src={ent.foto} alt="Foto del entrenamiento" /> : null}

      {ent.ejercicios.map((ex, i) => {
        const stats = statsEntrenamientoEjercicio(ent, ex)
        const cardio = ex.tipo === "cardio"
        return (
          <div key={i} style={{ marginTop: 14 }}>
            <div style={{ fontWeight: 700, marginBottom: 6 }}>{cardio ? "🏃" : "🏋️"} {escapeHtml(ex.nombre)}</div>
            <div className="srow-list">
              {ex.series.map((s, j) => (
                <div key={j} className={"srow" + (num(s.rpe) >= 5 ? " done" : "")} style={{ marginBottom: 6 }}>
                  <div className="srow-content" style={{ padding: "7px 10px" }}>
                    <span className="srow-num">{j + 1}</span>
                    <span className="srow-val">{cardio ? "⏱" : ""} {formatNum(s.peso)} {cardio ? "min" : "kg"}</span>
                    <span className="srow-val">{formatNum(s.reps)} reps</span>
                    <span className="srow-done">{num(s.rpe) >= 5 ? "✓" + num(s.rpe) : "—"}</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
              {cardio
                ? <>Tiempo total: <b>{formatNum(stats?.volumen)} min</b></>
                : <>Mejor 1RM: <b>{formatNum(stats?.best1RM)}</b> kg • Volumen: <b>{formatNum(stats?.volumen)}</b> kg</>}
            </div>
          </div>
        )
      })}

      {plantilla !== null ? (
        <div className="card" style={{ marginTop: 16 }}>
          <div className="field">
            <label>Nombre de la plantilla</label>
            <input type="text" autoFocus value={plantilla} placeholder="Ej: Pierna A"
              onChange={(e) => setPlantilla(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") guardarPlantilla() }} />
          </div>
          <div className="btn-row" style={{ gap: 8, marginTop: 8 }}>
            <button className="btn btn-primary" onClick={guardarPlantilla}>💾 Guardar plantilla</button>
            <button className="btn btn-ghost" onClick={() => setPlantilla(null)}>Cancelar</button>
          </div>
        </div>
      ) : null}

      <div className="modal-actions">
        {plantilla === null ? (
          <button className="btn btn-primary" onClick={() => setPlantilla(ent.nombre || "")}>📋 Guardar como plantilla</button>
        ) : null}
        <button className="btn btn-success" onClick={exportar}>⬇ Exportar CSV</button>
        <button className="btn btn-danger" onClick={eliminar}>Eliminar</button>
        <button className="btn btn-ghost" onClick={onClose}>Cerrar</button>
      </div>
    </Modal>
  )
}