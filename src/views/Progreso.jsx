import { useState, useMemo } from 'react'
import { useData } from '../context/DataContext'
import { esCardio, formatNum, toISO } from '../lib/util'
import { ejerciciosConFrecuencia, statsEntrenamientoEjercicio } from '../lib/store'
import LineChart from '../components/charts/LineChart'
import InformesMensuales from '../components/InformesMensuales'

const FRECUENTE_MIN = 10

const RANGOS = [
  { value: "1m", label: "Último mes" },
  { value: "3m", label: "Últimos 3 meses" },
  { value: "all", label: "Todo el historial" }
]

/* Último mes = últimos 30 días (incluido hoy); 3 meses = últimos 90 días */
function filtroRango(entrenamientos, rango) {
  if (rango === "all") return entrenamientos
  const cutoff = new Date()
  cutoff.setDate(cutoff.getDate() - (rango === "3m" ? 89 : 29))
  const isoCutoff = toISO(cutoff)
  return entrenamientos.filter(e => e.fecha >= isoCutoff)
}

export default function Progreso() {
  const { data, records } = useData()
  const [rango, setRango] = useState("all")

  const entrenamientosFiltrados = useMemo(() => filtroRango(data.entrenamientos, rango), [data.entrenamientos, rango])
  const conDatos = useMemo(() => ejerciciosConFrecuencia(entrenamientosFiltrados), [entrenamientosFiltrados])

  const [ejercicioSel, setEjercicioSel] = useState(null)
  const [metrica, setMetrica] = useState("1RM")

  if (!data.entrenamientos.length) {
    return (
      <>
        <h2 className="page-title">Progreso</h2>
        <p className="page-subtitle">Sigue la evolución de tus marcas.</p>
        <div className="empty"><span className="big">📈</span>Registra entrenamientos para ver tus gráficas de progreso.</div>
      </>
    )
  }

  let sel = ejercicioSel && conDatos.some(e => e.key === ejercicioSel) ? ejercicioSel : conDatos[0]?.key || null
  const ejActual = conDatos.find(e => e.key === sel)
  let met = metrica
  if (esCardio(ejActual?.tipo) && met === "1RM") met = "volumen"
  const esCardioEj = esCardio(ejActual?.tipo)
  const esFrecuente = ejActual?.sesiones >= FRECUENTE_MIN

  const puntos = sel ? seriesDatos(entrenamientosFiltrados, sel, met) : []
  const titulo = esCardioEj ? "Tiempo total (min)" : (met === "1RM" ? "1RM estimado (kg)" : met === "reps" ? "Repeticiones totales" : met === "repsSerie" ? "Repeticiones por serie" : "Volumen (kg)")

  const rangoLabel = RANGOS.find(r => r.value === rango)?.label || "Todo"

  return (
    <>
      <h2 className="page-title">Progreso</h2>
      <p className="page-subtitle">Evolución de 1RM, volumen, repeticiones y reps por serie, y tus récords históricos.</p>

      <div className="card">
        <div className="form-row">
          <div className="field">
            <label>Período</label>
            <div className="btn-row" style={{ gap: 6 }}>
              {RANGOS.map(r => (
                <button key={r.value} className={"btn btn-sm " + (rango === r.value ? "btn-primary" : "btn-ghost")} onClick={() => setRango(r.value)}>{r.label}</button>
              ))}
            </div>
          </div>
        </div>
        {!conDatos.length ? (
          <div className="empty">Sin entrenamientos en {rangoLabel.toLowerCase()}.</div>
        ) : <>
        <div className="form-row">
          <div className="field">
            <label>Ejercicio</label>
            <select value={sel || ""} onChange={(e) => setEjercicioSel(e.target.value)}>
              {conDatos.map(e => (
                <option key={e.key} value={e.key}>{e.nombre}{e.sesiones >= FRECUENTE_MIN ? " 🔥" : ""}{esCardio(e.tipo) ? " ⏱" : ""}</option>
              ))}
            </select>
          </div>
          <div className="field" style={{ flex: "0 0 170px" }}>
            <label>Métrica</label>
            <select value={met} onChange={(e) => setMetrica(e.target.value)}>
              <option value="volumen">{esCardioEj ? "Tiempo (min)" : "Volumen (kg)"}</option>
              {!esCardioEj && <option value="1RM">1RM (kg)</option>}
              {!esCardioEj && <option value="reps">Repeticiones</option>}
              {!esCardioEj && <option value="repsSerie">Reps / serie</option>}
            </select>
          </div>
        </div>
        <div className="chart-wrap">
          {puntos.length ? <LineChart puntos={puntos} nombre={ejActual?.nombre || ""} titulo={titulo} frecuente={esFrecuente} /> : <div className="empty">Sin datos para este ejercicio{rango !== "all" ? ` en ${rangoLabel.toLowerCase()}` : ""}.</div>}
        </div>
        </>}
      </div>

      <div className="card">
        <h3>📑 Informes mensuales</h3>
        <InformesMensuales />
      </div>

      <div className="card">
        <h3>🏆 Récords históricos</h3>
        <Records records={records} />
      </div>

      <div className="card">
        <h3>⭐ Estrellas conseguidas</h3>
        <Estrellas data={data} />
      </div>
    </>
  )
}

function seriesDatos(entrenamientos, key, metrica) {
  const puntos = []
  for (const ent of [...entrenamientos].sort((a, b) => a.fecha.localeCompare(b.fecha))) {
    const ex = ent.ejercicios.find(x => (x.ejercicioId || x.nombre) === key)
    if (!ex) continue
    const stats = statsEntrenamientoEjercicio(ent, ex)
    if (!stats) continue
    puntos.push({
      fecha: ent.fecha,
      valor: metrica === "1RM" ? stats.best1RM : metrica === "reps" ? stats.reps : metrica === "repsSerie" ? stats.repsPorSerie : stats.volumen,
      entId: ent.id,
      nombre: ent.nombre
    })
  }
  return puntos
}

function Records({ records }) {
  const { data } = useData()
  // Ejercicios que ya no están en el catálogo: el nombre con que se guardaron en el historial
  const nombreHist = {}
  for (const ent of data.entrenamientos) for (const ex of ent.ejercicios) nombreHist[ex.ejercicioId || ex.nombre] = ex.nombre
  const nombreDe = (key) => data.ejercicios.find(e => e.id === key)?.nombre || nombreHist[key] || key
  const keys = Object.keys(records).sort((a, b) => nombreDe(a).localeCompare(nombreDe(b), "es"))

  if (!keys.length) return <div className="empty">Todavía no hay récords registrados.</div>

  return (
    <div className="record-list">
      {keys.map(key => {
        const ej = data.ejercicios.find(e => e.id === key)
        const nombre = nombreDe(key)
        const r = records[key]
        const cardio = esCardio(ej?.tipo)
        return (
          <div key={key} className="record-row">
            <span className="record-name">{nombre}</span>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {cardio
                ? <span className={"badge " + (r.mejorVolumen ? "badge-star" : "badge-dim")}>{r.mejorVolumen ? "⭐ " : ""}Tiempo: {formatNum(r.mejorVolumen?.valor)} min</span>
                : <>
                    <span className={"badge " + (r.mejor1RM ? "badge-star" : "badge-dim")}>{r.mejor1RM ? "⭐ " : ""}1RM: {formatNum(r.mejor1RM?.valor)} kg</span>
                    <span className={"badge " + (r.mejorVolumen ? "badge-star" : "badge-dim")}>{r.mejorVolumen ? "⭐ " : ""}Vol: {formatNum(r.mejorVolumen?.valor)} kg</span>
                  </>}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function Estrellas({ data }) {
  const stars = []
  for (const ent of [...data.entrenamientos].sort((a, b) => b.fecha.localeCompare(a.fecha))) {
    (ent.estrellas || []).forEach(s => stars.push({ ...s, fecha: ent.fecha }))
  }
  const total = stars.length
  if (!total) return <div className="empty"><span className="big">⭐</span>Consigue tu primera estrella superando tu mejor 1RM o volumen.</div>

  const porEjercicio = {}
  stars.forEach(s => {
    const k = s.ejercicioId || s.nombre
    if (!porEjercicio[k]) porEjercicio[k] = { nombre: s.nombre, n: 0 }
    porEjercicio[k].n++
  })

  return (
    <>
      <p className="muted" style={{ marginBottom: 12 }}>
        Total: <b>{total}</b> estrella(s) ⭐ — las consigues al superar tu mejor 1RM o tu máximo volumen histórico.
      </p>
      <div className="record-list">
        {Object.entries(porEjercicio).sort((a, b) => b[1].n - a[1].n).map(([k, v]) => (
          <div key={k} className="record-row">
            <span className="record-name">{v.nombre}</span>
            <span className="badge badge-star">{"⭐".repeat(Math.min(v.n, 5))} {v.n}</span>
          </div>
        ))}
      </div>
    </>
  )
}