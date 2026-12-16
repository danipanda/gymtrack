import { useRef, useState } from 'react'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import { formatDuracion, formatFecha, formatNum, monthLabel, num, today } from '../lib/util'
import { filasCSV, downloadCSV, downloadJSON } from '../lib/csv'
import { esRespaldo, SCHEMA_VERSION } from '../lib/model'
import { parseHevy } from '../lib/hevy'
import EntrenamientoDetail from '../components/EntrenamientoDetail'
import Modal from '../components/Modal'

export default function Historial() {
  const { data, deleteEntrenamientos, importBackup, importarHevy } = useData()
  const toast = useToast()
  const [mesFiltro, setMesFiltro] = useState("todos")
  const [detalleEnt, setDetalleEnt] = useState(null)
  const [showImport, setShowImport] = useState(false)
  const [showHevy, setShowHevy] = useState(false)
  const [confirmVaciar, setConfirmVaciar] = useState(false)
  const [hevyResumen, setHevyResumen] = useState(null)
  const [hevyResult, setHevyResult] = useState(null)
  const fileRef = useRef(null)
  const hevyRef = useRef(null)

  const meses = [...new Set(data.entrenamientos.map(e => e.fecha.slice(0, 7)))].sort().reverse()
  let entrenamientos = [...data.entrenamientos].sort((a, b) => b.fecha.localeCompare(a.fecha))
  if (mesFiltro !== "todos") entrenamientos = entrenamientos.filter(e => e.fecha.startsWith(mesFiltro))

  const mesLabel = mesFiltro === "todos" ? "Todo el historial" : monthLabel(mesFiltro)

  function exportarMes() {
    if (!entrenamientos.length) { toast("No hay entrenamientos para exportar."); return }
    const soloCardio = entrenamientos.length > 0 &&
      entrenamientos.every(e => e.ejercicios.length > 0 && e.ejercicios.every(x => x.tipo === "cardio"))
    const hdr = soloCardio
      ? ["Fecha", "Sesión", "Ejercicio", "Grupo", "Serie", "Tiempo (min)", "Reps", "Tiempo total (min)", "RPE"]
      : ["Fecha", "Sesión", "Ejercicio", "Grupo", "Serie", "Peso (kg)", "Reps", "Volumen (kg)", "1RM (kg)", "RPE"]
    const filas = [hdr]
    for (const ent of entrenamientos) {
      const cuerpo = filasCSV(ent)
      cuerpo.slice(1).forEach(f => {
        if (!soloCardio && f.length === hdr.length - 1) f.splice(8, 0, "")
        filas.push(f)
      })
    }
    const volumen = entrenamientos.reduce((a, ent) => a + ent.ejercicios.reduce((x, ex) => x + ex.series.reduce((y, s) => y + num(s.peso) * num(s.reps), 0), 0), 0)
    const reps = entrenamientos.reduce((a, ent) => a + ent.ejercicios.reduce((x, ex) => x + ex.series.reduce((y, s) => y + num(s.reps), 0), 0), 0)
    const estrellas = entrenamientos.reduce((a, ent) => a + (ent.estrellas?.length || 0), 0)
    filas.push([], ["RESUMEN"], ["Sesiones", entrenamientos.length], ["Volumen total", formatNum(volumen)], ["Repeticiones totales", formatNum(reps)], ["Récords (estrellas)", estrellas])
    const sufijo = mesFiltro === "todos" ? "historico" : mesFiltro
    downloadCSV(`entrenamientos_${sufijo}.csv`, filas)
    toast("CSV mensual descargado ✓")
  }

  function exportarRespaldo() {
    // Con la versión, al importarlo no se repiten migraciones (que reañadirían ejercicios borrados)
    downloadJSON(`gymtrack_respaldo_${today()}.json`, JSON.stringify({ ...data, schemaVersion: SCHEMA_VERSION }, null, 2))
    toast("Respaldo descargado ✓")
  }

  function limpiarMes() {
    if (!entrenamientos.length) return
    setConfirmVaciar(true)
  }

  function confirmarVaciar() {
    deleteEntrenamientos(entrenamientos.map(e => e.id))
    setConfirmVaciar(false)
    toast("Entrenamientos eliminados.")
  }

  async function confirmarImportar(file) {
    if (!file) { toast("Selecciona un archivo .json."); return }
    try {
      const text = await file.text()
      const obj = JSON.parse(text)
      if (!esRespaldo(obj)) { toast("El archivo no es un respaldo válido de GymTrack."); return }
      const ok = await importBackup(obj)
      if (ok) {
        setShowImport(false)
        toast("Datos importados ✓")
      }
    } catch (e) {
      toast("Archivo no válido: " + e.message)
    }
  }

  async function analizarHevy(file) {
    if (!file) { toast("Selecciona un archivo .csv de Hevy."); return }
    try {
      const text = await file.text()
      const result = parseHevy(text, data.ejercicios)
      setHevyResult(result)
      setHevyResumen(result.resumen)
    } catch (e) {
      toast("No se pudo analizar el CSV: " + e.message)
    }
  }

  async function confirmarImportHevy() {
    if (!hevyResult) return
    const count = hevyResult.entrenamientos.length
    const ok = await importarHevy(hevyResult)
    if (ok) {
      setShowHevy(false)
      setHevyResult(null)
      setHevyResumen(null)
      toast(`Importados ${count} entrenamientos de Hevy ✓`)
    }
  }

  return (
    <>
      <h2 className="page-title">Historial de entrenamientos</h2>
      <p className="page-subtitle">Revisa tus sesiones y descárgalas en CSV.</p>

      <div className="card history-filters">
        <div className="field">
          <label>Mes</label>
          <select value={mesFiltro} onChange={(e) => setMesFiltro(e.target.value)}>
            <option value="todos">Todos los meses</option>
            {meses.map(m => <option key={m} value={m}>{monthLabel(m)}</option>)}
          </select>
        </div>
        <div className="field" style={{ flex: "0 0 auto" }}>
          <label>&nbsp;</label>
          <button className="btn btn-success" onClick={exportarMes}>⬇ Exportar {mesFiltro === "todos" ? "todo" : "mes"} en CSV</button>
        </div>
        <div className="field" style={{ flex: "0 0 auto" }}>
          <label>&nbsp;</label>
          <button className="btn btn-ghost" onClick={limpiarMes}>🗑 Vaciar mes</button>
        </div>
      </div>

      <p className="muted" style={{ marginBottom: 12 }}><b>{mesLabel}</b> — {entrenamientos.length} sesión(es)</p>

      {entrenamientos.length ? (
        entrenamientos.map((ent, i) => {
          const seriesTot = ent.ejercicios.reduce((a, ex) => a + ex.series.length, 0)
          const volumen = ent.ejercicios.reduce((a, ex) => a + ex.series.reduce((x, s) => x + num(s.peso) * num(s.reps), 0), 0)
          const allCardio = ent.ejercicios.length > 0 && ent.ejercicios.every(x => x.tipo === "cardio")
          return (
            <div key={ent.id} className="history-item" onClick={() => setDetalleEnt(ent)}>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                {ent.foto
                  ? <img className="photo-thumb" src={ent.foto} alt="foto" />
                  : <div className="photo-thumb" style={{ background: "var(--card-2)" }} />}
                <div>
                  <div className="date">📅 {formatFecha(ent.fecha)}{ent.nombre ? ` — ${ent.nombre}` : ""}</div>
                  <div className="sub">
                    {ent.ejercicios.length} ejercicios • {seriesTot} series • {formatNum(volumen)} {allCardio ? "min" : "kg"} volumen
                    {ent.duracion ? <> • ⏱ {formatDuracion(ent.duracion)}</> : ""}
                    {ent.estrellas?.length ? <> • <span className="star">{ent.estrellas.length} ⭐</span></> : ""}
                  </div>
                </div>
              </div>
              <span className="muted">Ver →</span>
            </div>
          )
        })
      ) : (
        <div className="empty"><span className="big">📭</span>No hay entrenamientos para este filtro.</div>
      )}

      <div className="card" style={{ marginTop: 16 }}>
        <h3>💾 Respaldo de datos</h3>
        <p className="muted" style={{ fontSize: 13, marginBottom: 12 }}>
          Descarga todos tus datos en un archivo para guardarlos o moverlos a otro dispositivo. Después impórtalo desde el nuevo móvil.
        </p>
        <div className="btn-row" style={{ gap: 10 }}>
          <button className="btn btn-primary" onClick={exportarRespaldo}>⬇ Exportar respaldo (JSON)</button>
          <button className="btn btn-ghost" onClick={() => setShowImport(true)}>⬆ Importar respaldo</button>
          <button className="btn btn-ghost" onClick={() => setShowHevy(true)}>📥 Importar desde Hevy</button>
        </div>
        <p className="muted" style={{ fontSize: 13, marginTop: 8 }}>
          Hevy exporta el historial como CSV. GymTrack lee tus sesiones y las añade al final, sin borrar nada.
        </p>
      </div>

      <EntrenamientoDetail ent={detalleEnt} onClose={() => setDetalleEnt(null)} />

      <Modal open={confirmVaciar} onClose={() => setConfirmVaciar(false)}>
        <h3>🗑 Vaciar {mesFiltro === "todos" ? "historial" : "mes"}</h3>
        <p className="modal-sub">
          ¿Eliminar los <b>{entrenamientos.length}</b> entrenamiento(s) de este filtro? Esta acción no se puede deshacer.
        </p>
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={() => setConfirmVaciar(false)}>Cancelar</button>
          <button className="btn btn-danger" onClick={confirmarVaciar}>Sí, eliminar</button>
        </div>
      </Modal>

      <Modal open={showImport} onClose={() => setShowImport(false)}>
        <h3>💾 Importar respaldo</h3>
        <p className="modal-sub">Selecciona un archivo <b>.json</b> exportado desde GymTrack. Al importar, <b>se sustituirá</b> la información actual.</p>
        <div className="field">
          <input type="file" ref={fileRef} accept=".json,application/json" />
        </div>
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={() => setShowImport(false)}>Cancelar</button>
          <button className="btn btn-primary" onClick={() => confirmarImportar(fileRef.current?.files?.[0])}>Importar</button>
        </div>
      </Modal>

      <Modal open={showHevy} onClose={() => { setShowHevy(false); setHevyResult(null); setHevyResumen(null) }}>
        <h3>📥 Importar desde Hevy</h3>
        <p className="modal-sub">
          Selecciona el archivo <b>.csv</b> que exporta Hevy (Ajustes → Exportar datos). Se añadirán tus entrenamientos sin borrar los actuales.
        </p>
        {!hevyResumen ? (
          <>
            <div className="field">
              <input type="file" ref={hevyRef} accept=".csv,text/csv" />
            </div>
            <div className="modal-actions">
              <button className="btn btn-ghost" onClick={() => { setShowHevy(false); setHevyResult(null); setHevyResumen(null) }}>Cancelar</button>
              <button className="btn btn-primary" onClick={() => analizarHevy(hevyRef.current?.files?.[0])}>Analizar archivo</button>
            </div>
          </>
        ) : (
          <>
            <div className="card" style={{ margin: "8px 0" }}>
              <div className="modal-sub" style={{ margin: 0 }}>
                {hevyResumen.sesiones} sesiones · {hevyResumen.filas} series en el CSV.
                <br />
                {hevyResumen.coinciden} ejercicios coinciden con tu catálogo · <b>{hevyResumen.nuevos} se añadirán como nuevos</b>.
              </div>
            </div>
            <div className="modal-actions">
              <button className="btn btn-ghost" onClick={() => { setHevyResult(null); setHevyResumen(null) }}>Volver</button>
              <button className="btn btn-primary" onClick={confirmarImportHevy}>Importar todo</button>
            </div>
          </>
        )}
      </Modal>
    </>
  )
}