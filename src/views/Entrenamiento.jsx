import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import {
  calc1RM, cronoTranscurrido, esCardio, formatFecha, formatNum, formatReloj, mevDe, num,
  parteById, resizeImage, semanaActual, today
} from '../lib/util'
import { getHistoricalBest, seriesSemana, statsEntrenamientoEjercicio, SNACKS } from '../lib/store'
import { uid, descansoDefault } from '../lib/model'
import { useReorder } from '../lib/useReorder'
import Modal from '../components/Modal'
import Srow from '../components/Srow'
import EjercicioOptions from '../components/EjercicioOptions'
import RestTimer from '../components/RestTimer'
import RestConfigModal from '../components/RestConfigModal'

/* Sesión en curso: se guarda en este dispositivo para no perderla al cambiar
   de pestaña, recargar o cerrar la app. Se borra al finalizar o descartar. */
function leerSesion(clave) {
  try {
    const s = JSON.parse(localStorage.getItem(clave))
    if (!(s?.id && s.fecha && Array.isArray(s.items))) return null
    // Sesiones empezadas antes de existir el cronómetro: cuenta desde ahora
    return s.crono ? s : { ...s, crono: { acumulado: 0, desde: Date.now() } }
  } catch { return null }
}

function guardarSesion(clave, sesion) {
  try {
    if (sesion) localStorage.setItem(clave, JSON.stringify(sesion))
    else localStorage.removeItem(clave)
  } catch { /* cuota llena: la sesión sigue en memoria */ }
}

/* ¿La serie cuenta? Fuerza: basta con reps (0 kg = peso corporal). Cardio: minutos. */
function serieValida(ser, cardio) {
  return cardio ? num(ser.peso) > 0 : num(ser.peso) >= 0 && num(ser.reps) > 0
}

export default function Entrenamiento() {
  const { user } = useAuth()
  const claveSesion = `gymtrack_sesion_v1_${user.uid}`
  const { data, saveEntrenamiento, addEjercicio, updateEjercicio } = useData()
  const toast = useToast()
  const [sesion, setSesion] = useState(() => leerSesion(claveSesion))
  useEffect(() => { guardarSesion(claveSesion, sesion) }, [claveSesion, sesion])
  const [showAdd, setShowAdd] = useState(false)
  const [finish, setFinish] = useState(null) // { foto }
  const [recordsModal, setRecordsModal] = useState(null) // { estrellas }
  const [timer, setTimer] = useState(null) // { itemId, duration, key }
  const [reorderMode, setReorderMode] = useState(false)
  // Al terminar/cancelar la sesión, o si quedan <2 ejercicios, salir del modo reordenar
  const nItems = sesion?.items.length ?? 0
  useEffect(() => { if (nItems < 2) setReorderMode(false) }, [nItems])

  const hist = sesion ? getHistoricalBest(data.entrenamientos, sesion.id) : {}

  function iniciarSesion({ fecha, nombre, rutinaId }) {
    const rutina = rutinaId ? data.rutinas.find(r => r.id === rutinaId) : null
    const items = []
    if (rutina) {
      for (const item of rutina.items) {
        const ej = data.ejercicios.find(e => e.id === item.ejercicioId)
        if (!ej) continue
        const series = []
        for (let i = 0; i < item.series; i++) series.push({ peso: "", reps: "" })
        if (esCardio(ej.tipo) && ej.tiempoDefecto) series[0] = { peso: ej.tiempoDefecto, reps: 1 }
        items.push({ id: uid(), ejercicioId: ej.id, nombre: ej.nombre, grupo: ej.grupo || "", tipo: ej.tipo || "fuerza", descanso: ej.descanso || 120, series })
      }
    }
    setSesion({ id: uid(), fecha, nombre, items, crono: { acumulado: 0, desde: Date.now() } })
  }

  function seriesSemanaSesion(grupo) {
    let n = seriesSemana(data.entrenamientos, grupo)
    if (sesion) {
      const { ini, fin } = semanaActual()
      if (sesion.fecha >= ini && sesion.fecha < fin) {
        for (const it of sesion.items) if (it.grupo === grupo) n += it.series.filter(s => serieValida(s, esCardio(it.tipo))).length
      }
    }
    return n
  }

  function updateSerie(itemId, idx, campo, valor) {
    setSesion(s => ({
      ...s,
      items: s.items.map(it => it.id === itemId
        ? { ...it, series: it.series.map((ser, j) => j === idx ? { ...ser, [campo]: valor } : ser) }
        : it)
    }))
  }

  function anadirSerie(itemId) {
    setSesion(s => ({
      ...s,
      items: s.items.map(it => it.id === itemId ? { ...it, series: [...it.series, { peso: "", reps: "" }] } : it)
    }))
  }

  function quitarSerie(itemId, idx) {
    setSesion(s => ({
      ...s,
      items: s.items.map(it => it.id === itemId ? { ...it, series: it.series.filter((_, j) => j !== idx) } : it)
    }))
  }

  function quitarEjercicio(itemId) {
    setSesion(s => ({ ...s, items: s.items.filter(i => i.id !== itemId) }))
  }

  function reorderEjercicio(from, to) {
    setSesion(s => {
      const items = [...s.items]
      const [moved] = items.splice(from, 1)
      items.splice(to, 0, moved)
      return { ...s, items }
    })
  }

  function moveEjercicioUp(idx) {
    if (idx <= 0) return
    setSesion(s => {
      const items = [...s.items]
      ;[items[idx - 1], items[idx]] = [items[idx], items[idx - 1]]
      return { ...s, items }
    })
  }
  function moveEjercicioDown(idx) {
    setSesion(s => {
      if (idx >= s.items.length - 1) return s
      const items = [...s.items]
      ;[items[idx], items[idx + 1]] = [items[idx + 1], items[idx]]
      return { ...s, items }
    })
  }

  async function confirmarAnadirEjercicio(payload) {
    let ej = null
    if (payload.ejercicioId) {
      ej = data.ejercicios.find(e => e.id === payload.ejercicioId)
    } else if (payload.nombreNuevo) {
      ej = await addNuevoEjercicio(payload)
    } else {
      toast("Selecciona un ejercicio o escribe uno nuevo.")
      return
    }
    if (!ej) return
    const series = []
    for (let i = 0; i < payload.nSeries; i++) series.push({ peso: "", reps: "" })
    if (esCardio(ej.tipo) && ej.tiempoDefecto) series[0] = { peso: ej.tiempoDefecto, reps: 1 }
    setSesion(s => ({
      ...s,
      items: [...s.items, {
        id: uid(), ejercicioId: ej.id, nombre: ej.nombre, grupo: ej.grupo || payload.grupo || "", tipo: ej.tipo || payload.tipo || "fuerza", descanso: ej.descanso || 120, series
      }]
    }))
    setShowAdd(false)
  }

  async function addNuevoEjercicio(payload) {
    return await addEjercicio(payload.nombreNuevo, payload.grupo, payload.tipo, payload.tiempoDefecto || null)
  }

  function cancelarSesion() {
    if (confirm("¿Descartar este entrenamiento sin guardar?")) {
      setSesion(null)
      setTimer(null)
    }
  }

  function onSeriesChecked(itemId) {
    if (!sesion) return
    const item = sesion.items.find(it => it.id === itemId)
    if (!item) return
    const duracion = item.descanso || 120
    setTimer({ itemId, duration: duracion, key: Date.now() })
  }

  function updateDescanso(itemId, newDescanso) {
    setSesion(s => ({
      ...s,
      items: s.items.map(it => it.id === itemId ? { ...it, descanso: newDescanso } : it)
    }))
    const item = sesion?.items.find(it => it.id === itemId)
    if (item?.ejercicioId) {
      updateEjercicio(item.ejercicioId, { descanso: newDescanso })
    }
  }

  function abrirFinalizar() {
    if (finish) return
    if (!sesion || sesion.items.length === 0) {
      toast("Añade al menos un ejercicio con series antes de finalizar.")
      return
    }
    setFinish({ minutos: Math.max(1, Math.round(cronoTranscurrido(sesion.crono) / 60000)) })
  }

  function alternarCrono() {
    setSesion(s => {
      const c = s.crono || { acumulado: 0, desde: null }
      const ahora = Date.now()
      return { ...s, crono: c.desde
        ? { acumulado: cronoTranscurrido(c, ahora), desde: null }
        : { acumulado: c.acumulado, desde: ahora } }
    })
  }

  async function finalizar(foto, minutos) {
    const s = sesion
    if (!s) return
    const esCardioItem = item => esCardio(item.tipo)
    // Sin peso escrito vale el de la última vez, que es el que se ve en la casilla
    const items = s.items.map(item => {
      if (esCardioItem(item)) return item
      const previos = ultimosValores(data.entrenamientos, item.ejercicioId, item.nombre, "peso")
      return {
        ...item,
        series: item.series.map((ser, i) =>
          ser.peso === "" || ser.peso == null ? { ...ser, peso: num(previos?.[i]) } : ser)
      }
    })
    const sinReps = items.reduce((n, item) => n + (esCardioItem(item) ? 0 :
      item.series.filter((ser, i) => num(s.items.find(x => x.id === item.id).series[i].peso) > 0 && !serieValida(ser, false)).length), 0)
    const ejercicios = items
      .map(item => ({
        ejercicioId: item.ejercicioId,
        nombre: item.nombre,
        grupo: item.grupo || "",
        tipo: item.tipo || "fuerza",
        series: item.series
          .filter(ser => serieValida(ser, esCardioItem(item)))
          .map(ser => ({
            peso: num(ser.peso),
            reps: esCardioItem(item) ? Math.max(1, num(ser.reps) || 1) : num(ser.reps),
            rpe: num(ser.rpe) >= 5 ? num(ser.rpe) : null
          }))
      }))
      .filter(item => item.series.length > 0)

    if (!ejercicios.length) {
      toast("No hay series válidas para guardar.")
      return
    }

    const histPrev = getHistoricalBest(data.entrenamientos, s.id)
    const estrellas = []
    for (const ex of ejercicios) {
      const key = ex.ejercicioId || ex.nombre
      const stats = statsEntrenamientoEjercicio({ ejercicios: [ex] }, ex)
      if (!stats) continue
      const cardio = esCardio(ex.tipo)
      if (stats.best1RM > num(histPrev[key]?.mejor1RM)) {
        estrellas.push({ tipo: "1RM", ejercicioId: ex.ejercicioId, nombre: ex.nombre, valor: stats.best1RM })
      }
      if (stats.volumen > num(histPrev[key]?.mejorVolumen)) {
        estrellas.push({ tipo: cardio ? "tiempo" : "volumen", ejercicioId: ex.ejercicioId, nombre: ex.nombre, valor: stats.volumen })
      }
    }

    const duracion = num(minutos) > 0 ? Math.round(num(minutos) * 60) : null
    const ent = { id: s.id, fecha: s.fecha, nombre: s.nombre || "", foto: foto || null, duracion, ejercicios, estrellas }
    const guardado = saveEntrenamiento(ent)
    guardarSesion(claveSesion, null) // ya está en los datos locales
    await guardado
    setSesion(null)
    setFinish(null)
    toast("Entrenamiento guardado ✓")
    if (sinReps) toast(`${sinReps} serie(s) sin repeticiones no se han guardado.`)

    if (estrellas.length) {
      setRecordsModal(estrellas)
      estrellas.forEach(e => toast(`⭐ Nuevo récord de ${e.tipo} en ${e.nombre}`, true, 6000))
    }
  }

  async function guardarSnack(snack) {
    const ent = {
      id: uid(),
      fecha: today(),
      nombre: "Snack: " + snack.nombre,
      foto: null,
      snack: true,
      ejercicios: [{
        ejercicioId: snack.id,
        nombre: snack.nombre,
        grupo: snack.grupo,
        tipo: "fuerza",
        series: [{ peso: 0, reps: snack.reps, rpe: null }]
      }],
      estrellas: []
    }
    await saveEntrenamiento(ent)
    toast(`🍿 Snack guardado: ${snack.nombre}`)
  }

  if (!sesion) {
    return (
      <>
        <StartForm rutinas={data.rutinas} onStart={iniciarSesion} />
        <SnacksCard onSnack={guardarSnack} />
      </>
    )
  }

  const totalSeries = sesion.items.reduce((a, i) => a + i.series.length, 0)
  return (
    <>
      <div className="flex-between">
        <div>
          <h2 className="page-title">Entrenamiento en curso</h2>
          <p className="page-subtitle">
            📅 {formatFecha(sesion.fecha)}
            {sesion.nombre ? <> — <b>{sesion.nombre}</b></> : ""}
            • {sesion.items.length} ejercicios • {totalSeries} series
          </p>
          <CronoSesion crono={sesion.crono} onToggle={alternarCrono} />
        </div>
        <div className="flex-between" style={{ gap: 8 }}>
          {(sesion.items.length >= 2 || reorderMode) && (
            <button className={"btn btn-sm " + (reorderMode ? "btn-primary" : "btn-ghost")} onClick={() => setReorderMode(!reorderMode)}>
              {reorderMode ? "✓ Listo" : "🔀 Reordenar"}
            </button>
          )}
          <button className="btn btn-ghost" onClick={() => setShowAdd(true)}>+ Ejercicio</button>
          <button className="btn btn-success" onClick={abrirFinalizar}>Finalizar ✓</button>
        </div>
      </div>

      <div className={"reorder-list" + (reorderMode ? " reorder-active" : "")}>
        {sesion.items.map((item, idx) => (
          <ExerciseBlock
            key={item.id}
            item={item}
            reorderIndex={idx}
            onReorder={reorderEjercicio}
            compact={reorderMode}
            onMoveUp={moveEjercicioUp}
            onMoveDown={moveEjercicioDown}
            total={sesion.items.length}
            hist={hist}
            entrenamientos={data.entrenamientos}
            seriesSemanaSesion={seriesSemanaSesion}
            onUpdate={updateSerie}
            onAddSerie={anadirSerie}
            onRemoveSerie={quitarSerie}
            onRemoveEjercicio={quitarEjercicio}
            onSeriesChecked={onSeriesChecked}
            onUpdateDescanso={updateDescanso}
          />
        ))}
      </div>

      <div className="card" style={{ display: "flex", gap: 10, justifyContent: "flex-end", flexWrap: "wrap" }}>
        <button className="btn btn-ghost" onClick={cancelarSesion}>Descartar</button>
        <button className="btn btn-success" onClick={abrirFinalizar}>Finalizar y guardar ✓</button>
      </div>

      {showAdd && (
        <AddExerciseModal
          ejercicios={data.ejercicios}
          entrenamientos={data.entrenamientos}
          seriesSemanaSesion={seriesSemanaSesion}
          onClose={() => setShowAdd(false)}
          onConfirm={confirmarAnadirEjercicio}
        />
      )}

      {finish && (
        <FinishModal
          finish={finish}
          onClose={() => setFinish(null)}
          onSave={finalizar}
        />
      )}

      <RecordsModal records={recordsModal} onClose={() => setRecordsModal(null)} />

      {timer && (
        <RestTimer
          key={timer.key}
          duration={timer.duration}
          onDismiss={() => setTimer(null)}
        />
      )}
    </>
  )
}

function StartForm({ rutinas, onStart }) {
  const [fecha, setFecha] = useState(today())
  const [nombre, setNombre] = useState("")
  const [rutinaId, setRutinaId] = useState("")

  return (
    <>
      <h2 className="page-title">Nuevo entrenamiento</h2>
      <p className="page-subtitle">Registra tus ejercicios y series de hoy.</p>
      <div className="card">
        <div className="form-row">
          <div className="field">
            <label>Fecha</label>
            <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
          </div>
          <div className="field">
            <label>Nombre (opcional)</label>
            <input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej: Pecho y tríceps" />
          </div>
        </div>
        <div className="form-row">
          <div className="field">
            <label>Partir de una rutina</label>
            <select value={rutinaId} onChange={(e) => setRutinaId(e.target.value)}>
              <option value="">— Sin rutina (añadir ejercicios manualmente) —</option>
              {rutinas.filter(r => r.id && r.nombre).map(r => <option key={r.id} value={r.id}>{r.nombre}</option>)}
            </select>
          </div>
          <div className="field" style={{ flex: "0 0 auto" }}>
            <label>&nbsp;</label>
            <button className="btn btn-primary btn-block" onClick={() => onStart({ fecha, nombre, rutinaId })}>Comenzar 🏁</button>
          </div>
        </div>
        {rutinas.length === 0 ? (
          <p className="muted" style={{ fontSize: 13 }}>💡 Aún no hay rutinas. Puedes crear una en la pestaña <b>Rutinas</b>.</p>
        ) : ""}
      </div>
    </>
  )
}

function SnacksCard({ onSnack }) {
  const [guardando, setGuardando] = useState(null)

  async function pulsar(s) {
    if (guardando) return
    setGuardando(s.id)
    try { await onSnack(s) } finally { setGuardando(null) }
  }

  return (
    <div className="card snacks-card">
      <h3>🍿 Snacks de movimiento</h3>
      <p className="muted" style={{ fontSize: 13 }}>Una serie rápida que se guarda al instante en el día de hoy.</p>
      <div className="snacks-grid">
        {SNACKS.map(s => (
          <button key={s.id} className="btn snack-btn" disabled={!!guardando} onClick={() => pulsar(s)}>
            {s.nombre}
          </button>
        ))}
      </div>
    </div>
  )
}

function ExerciseBlock({ item, reorderIndex, onReorder, compact, onMoveUp, onMoveDown, total, hist, entrenamientos, seriesSemanaSesion, onUpdate, onAddSerie, onRemoveSerie, onRemoveEjercicio, onSeriesChecked, onUpdateDescanso }) {
  const cardio = esCardio(item.tipo)
  const ultimosPesos = ultimosValores(entrenamientos, item.ejercicioId, item.nombre, "peso")
  const ultimosReps = ultimosValores(entrenamientos, item.ejercicioId, item.nombre, "reps")
  const mev = mevDe(item.grupo)
  const seriesSem = seriesSemanaSesion(item.grupo)
  const mevOk = mev !== null && seriesSem >= mev
  const [showRestConfig, setShowRestConfig] = useState(false)

  const { onPointerDown } = useReorder(reorderIndex, onReorder)

  if (compact) {
    return (
      <div className="reorder-item reorder-compact">
        <span className="reorder-idx">{reorderIndex + 1}</span>
        <span className="drag-handle" role="button" aria-label="Arrastrar para reordenar" onPointerDown={onPointerDown}>⋮⋮</span>
        <span className="reorder-name">
          {cardio ? "🏃" : "🏋️"} {item.nombre}
          {item.grupo ? <span className="badge badge-dim" style={{ marginLeft: 6, fontSize: 10 }}>{(parteById(item.grupo).nombre)}</span> : ""}
        </span>
        <span className="reorder-arrows">
          <button type="button" className="reorder-arrow" disabled={reorderIndex === 0} onClick={() => onMoveUp(reorderIndex)} aria-label="Mover arriba">▲</button>
          <button type="button" className="reorder-arrow" disabled={reorderIndex === total - 1} onClick={() => onMoveDown(reorderIndex)} aria-label="Mover abajo">▼</button>
        </span>
      </div>
    )
  }

  const key = item.ejercicioId || item.nombre
  const best1RM = cardio ? 0 : num(hist[key]?.mejor1RM)
  const bestVol = num(hist[key]?.mejorVolumen)
  const { best1RMActual, volActual } = statsItem(item)
  const esRecord1RM = !cardio && best1RMActual > best1RM && best1RMActual > 0
  const esRecordVol = volActual > bestVol && volActual > 0

  const descansoMin = Math.floor((item.descanso || 120) / 60)
  const descansoSec = (item.descanso || 120) % 60

  function handleInputSerie(itemId, idx, campo, valor) {
    onUpdate(itemId, idx, campo, valor)
  }

  function handleRpeSerie(itemId, idx, valor) {
    const wasDone = num(item.series[idx]?.rpe) >= 5
    onUpdate(itemId, idx, "rpe", valor)
    const isNowDone = num(valor) >= 5
    if (!wasDone && isNowDone) {
      onSeriesChecked(itemId)
    }
  }

  return (
    <div className="exercise-block reorder-item" data-item={item.id}>
      <div className="ex-head">
        <span className="drag-handle" role="button" aria-label="Arrastrar para reordenar" onPointerDown={onPointerDown}>⋮⋮</span>
        <h4>
          {cardio ? "🏃" : "🏋️"} {item.nombre}
          {item.grupo ? <span className="badge badge-dim">{(parteById(item.grupo).nombre)}</span> : ""}
          {cardio ? <span className="badge badge-dim">⏱ min</span> : ""}
          <span className="badge badge-dim">{item.series.length} series</span>
          <span className="srow-hint">→ RPE · ← borrar</span>
        </h4>
        <div className="ex-head-acciones">
          {mev !== null && (
            <span
              className={"mev-badge" + (mevOk ? " ok" : "")}
              title={`Volumen mínimo efectivo semanal: ${mev} series · llevas ${seriesSem} esta semana`}
            >
              {seriesSem}/{mev}{mevOk ? " ✓" : ""}
            </span>
          )}
          <button className="btn btn-ghost btn-sm" onClick={() => onRemoveEjercicio(item.id)}>✕</button>
        </div>
      </div>

      <div className="srow-list">
        {item.series.map((ser, i) => (
          <Srow
            key={i}
            itemId={item.id}
            idx={i}
            ser={ser}
            cardio={cardio}
            prevPeso={ultimosPesos?.[i]}
            prevReps={ultimosReps?.[i]}
            best1RM={best1RM}
            onInput={handleInputSerie}
            onRpe={handleRpeSerie}
            onRemove={onRemoveSerie}
          />
        ))}
      </div>

      <div className="flex-between" style={{ marginTop: 10 }}>
        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
          <button className="btn btn-ghost btn-sm" onClick={() => onAddSerie(item.id)}>+ Añadir serie</button>
          <button
            className="btn btn-ghost btn-sm rest-config-btn"
            onClick={() => setShowRestConfig(true)}
            title={`Descanso: ${descansoMin}:${String(descansoSec).padStart(2, "0")} — Clic para cambiar`}
          >
            🕐 {descansoMin}:{String(descansoSec).padStart(2, "0")}
          </button>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
          {cardio
            ? <span className="badge badge-dim">Tiempo total: <b>{fmtUnidad(volActual, item.tipo)}</b></span>
            : <>
                <span className="badge badge-dim">Mejor 1RM sesión: <b>{fmtKg(best1RMActual)}</b></span>
                <span className="badge badge-dim">Volumen: <b>{fmtUnidad(volActual, item.tipo)}</b></span>
              </>}
          {esRecord1RM ? <span className="badge badge-star">⭐ Récord 1RM</span> : ""}
          {esRecordVol ? <span className="badge badge-star">⭐ {cardio ? "Récord tiempo" : "Récord volumen"}</span> : ""}
        </div>
      </div>

      <RestConfigModal
        open={showRestConfig}
        value={item.descanso || 120}
        onConfirm={(n) => onUpdateDescanso(item.id, n)}
        onClose={() => setShowRestConfig(false)}
      />
    </div>
  )
}

function ultimosValores(entrenamientos, ejercicioId, nombre, campo) {
  const key = ejercicioId || nombre
  const lista = [...entrenamientos].sort((a, b) => b.fecha.localeCompare(a.fecha))
  for (const ent of lista) {
    const ex = ent.ejercicios.find(x => (x.ejercicioId || x.nombre) === key)
    if (ex) return ex.series.map(s => s[campo])
  }
  return null
}

function statsItem(item) {
  const best1RMActual = Math.max(0, ...item.series.map(s => calc1RM(s.peso, s.reps)))
  const volActual = item.series.reduce((a, s) => a + num(s.peso) * num(s.reps), 0)
  return { best1RMActual, volActual }
}

function fmtKg(v) {
  const n = num(v)
  return n ? n.toLocaleString("es-ES", { maximumFractionDigits: 1 }) + " kg" : "—"
}

function fmtUnidad(v, tipo) {
  const n = num(v)
  if (!n) return "—"
  return n.toLocaleString("es-ES", { maximumFractionDigits: 1 }) + " " + (esCardio(tipo) ? "min" : "kg")
}

function AddExerciseModal({ ejercicios, entrenamientos, seriesSemanaSesion, onClose, onConfirm }) {
  const toast = useToast()
  const [ejercicioId, setEjercicioId] = useState("")
  const [nombreNuevo, setNombreNuevo] = useState("")
  const [grupo, setGrupo] = useState("pecho")
  const [tipo, setTipo] = useState("fuerza")
  const [tiempoDefecto, setTiempoDefecto] = useState("")
  const [nSeries, setNSeries] = useState(3)

  function confirmar() {
    onConfirm({ ejercicioId, nombreNuevo: nombreNuevo.trim(), grupo, tipo, tiempoDefecto: num(tiempoDefecto), nSeries: Math.max(1, num(nSeries) || 3) })
  }

  return (
    <Modal open onClose={onClose}>
      <h3>Añadir ejercicio</h3>
      <p className="modal-sub">Selecciona uno del catálogo o crea uno nuevo.</p>

      <div className="field-inline">
        <label htmlFor="modal-ej-select">Ejercicio existente</label>
        <EjercicioOptions
          ejercicios={ejercicios}
          entrenamientos={entrenamientos}
          value={ejercicioId}
          onChange={setEjercicioId}
          emptyLabel="— Selecciona —"
        />
      </div>
      <p className="muted" style={{ fontSize: 12, marginTop: 6 }}>X/Y = series de esa parte esta semana / mínimo efectivo semanal.</p>

      <hr className="sep" style={{ margin: "14px 0" }} />

      <div className="nuevo-ejercicio">
        <p className="nuevo-ejercicio-titulo">➕ O crea uno nuevo</p>
        <div className="form-row">
          <div className="field"><label>Nombre</label><input type="text" value={nombreNuevo} onChange={(e) => setNombreNuevo(e.target.value)} placeholder="Nombre del ejercicio" /></div>
          <div className="field">
            <label>Parte corporal</label>
            <select value={grupo} onChange={(e) => setGrupo(e.target.value)}>
              <option value="brazos">💪 Brazos</option>
              <option value="espalda">🎽 Espalda</option>
              <option value="pecho">🫁 Pecho</option>
              <option value="pierna-anterior">🦵 Pierna anterior</option>
              <option value="pierna-posterior">🍑 Pierna posterior</option>
              <option value="cardio">🏃 Cardio</option>
              <option value="core">🧱 Core</option>
            </select>
          </div>
        </div>
        <div className="form-row">
          <div className="field">
            <label>Tipo</label>
            <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
              <option value="fuerza">Fuerza (kg)</option>
              <option value="cardio">Cardio (tiempo)</option>
            </select>
          </div>
          {tipo === "cardio" && (
            <div className="field" style={{ flex: "0 0 120px" }}>
              <label>Duración (min)</label>
              <input type="number" value={tiempoDefecto} placeholder="75" min="1" onChange={(e) => setTiempoDefecto(e.target.value)} />
            </div>
          )}
          <div className="field" style={{ flex: "0 0 80px" }}><label>Series</label><input type="number" value={nSeries} min="1" onChange={(e) => setNSeries(e.target.value)} /></div>
        </div>
      </div>

      <div className="modal-actions">
        <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" onClick={confirmar}>Añadir</button>
      </div>
    </Modal>
  )
}

/* Cronómetro de la sesión: se calcula por la hora, así que sigue contando
   con la app cerrada. Pausar acumula lo transcurrido. */
function CronoSesion({ crono, onToggle }) {
  const [, setTick] = useState(0)
  const enMarcha = !!crono?.desde
  useEffect(() => {
    if (!enMarcha) return
    const t = setInterval(() => setTick(n => n + 1), 1000)
    return () => clearInterval(t)
  }, [enMarcha])
  return (
    <div className={"crono-sesion" + (enMarcha ? "" : " pausado")}>
      <span className="crono-tiempo" aria-label="Tiempo de entrenamiento">⏱ {formatReloj(cronoTranscurrido(crono))}</span>
      <button type="button" className="btn btn-sm btn-ghost" onClick={onToggle}>
        {enMarcha ? "⏸ Pausar" : "▶ Reanudar"}
      </button>
    </div>
  )
}

function FinishModal({ finish, onClose, onSave }) {
  const toast = useToast()
  const [foto, setFoto] = useState(null)
  const [minutos, setMinutos] = useState(String(finish.minutos))

  async function onFile(e) {
    const file = e.target.files[0]
    if (!file) return
    try {
      const dataUrl = await resizeImage(file)
      setFoto(dataUrl)
    } catch (err) {
      toast(err.message || "No se pudo procesar la foto.")
    }
  }

  return (
    <Modal open onClose={onClose}>
      <h3>📸 Entrenamiento completado</h3>
      <div className="field" style={{ maxWidth: 160 }}>
        <label>⏱ Duración (min)</label>
        <input type="number" inputMode="numeric" min="0" value={minutos} onChange={(e) => setMinutos(e.target.value)} />
      </div>
      <p className="modal-sub">Opcional: adjunta una foto del entrenamiento.</p>
      <input type="file" accept="image/*" onChange={onFile} />
      {foto && <img className="photo-preview" src={foto} alt="Vista previa" />}
      <div className="modal-actions">
        <button className="btn btn-ghost" onClick={() => onSave(null, minutos)}>Guardar sin foto</button>
        <button className="btn btn-success" onClick={() => onSave(foto, minutos)}>Guardar con foto 📷</button>
      </div>
    </Modal>
  )
}

function RecordsModal({ records, onClose }) {
  if (!records) return null
  return (
    <Modal open onClose={onClose}>
      <h3>🏆 ¡Entrenamiento guardado!</h3>
      <p className="modal-sub">Has conseguido nuevos récords históricos:</p>
      {records.map((e, i) => (
        <div key={i} className="record-row">
          <span className="record-name"><span className="star">⭐</span> {e.nombre}</span>
          <span className="badge badge-star">{e.tipo}: {formatNum(e.valor)} {e.tipo === "1RM" ? "kg" : "min"}</span>
        </div>
      ))}
      <div className="modal-actions">
        <button className="btn btn-primary" onClick={onClose}>Genial 💪</button>
      </div>
    </Modal>
  )
}