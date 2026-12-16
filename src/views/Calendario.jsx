import { useRef, useState } from 'react'
import { useData } from '../context/DataContext'
import { useAuth } from '../context/AuthContext'
import { varianteMuneco } from '../lib/munecos'
import {
  OBJETIVO_SEMANAL, formatFecha, formatNum, monthKey, monthLabel, parseDate, prevMonthKey, toISO, today
} from '../lib/util'
import { statsMes, detallePartesRango, detallePartesSemana, incluyeBaile, esSnack } from '../lib/store'
import MurataBody from '../components/charts/MurataBody'
import EjerciciosContabilizados from '../components/EjerciciosContabilizados'
import Heptagon from '../components/charts/Heptagon'
import EntrenamientoDetail from '../components/EntrenamientoDetail'

export default function Calendario() {
  const { data } = useData()
  const [cursor, setCursor] = useState(() => new Date())
  const [diaDetalle, setDiaDetalle] = useState(null)
  const [detalleEnt, setDetalleEnt] = useState(null)
  const detalleRef = useRef(null)

  const mesActual = monthKey(new Date())
  const mk = monthKey(cursor)
  const esMesActual = mk === mesActual

  function mover(dir) {
    const next = new Date(cursor.getFullYear(), cursor.getMonth() + dir, 1)
    if (monthKey(next) > mesActual) return
    setCursor(next)
    setDiaDetalle(null)
  }

  function irHoy() {
    const now = new Date()
    setCursor(new Date(now.getFullYear(), now.getMonth(), 1))
    setDiaDetalle(today())
    setTimeout(() => detalleRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 0)
  }

  function mostrarDia(fecha) {
    setDiaDetalle(fecha)
    setTimeout(() => detalleRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 0)
  }

  return (
    <>
      <div className="cal-head">
        <h2>📅 {monthLabel(mk)}</h2>
      </div>
      <div className="cal-nav">
        <button className="btn btn-ghost btn-sm" onClick={() => mover(-1)}>◀ Anterior</button>
        <button className="btn btn-ghost btn-sm" onClick={irHoy}>Hoy</button>
        <button className="btn btn-ghost btn-sm" disabled={esMesActual} onClick={() => mover(1)}>Siguiente ▶</button>
      </div>

      <div className="card" style={{ padding: 14 }}>
        <Grid mk={mk} onDay={mostrarDia} />
        <div className="cal-legend">
          <span><i style={{ background: "var(--accent)" }} />Entreno</span>
          <span><i style={{ background: "var(--accent-2)" }} />Incluye baile</span>
          <span><i style={{ background: "var(--snack)" }} />Solo snacks</span>
        </div>
      </div>

      {diaDetalle ? (
        <div className="card" ref={detalleRef}>
          <DetalleDia fecha={diaDetalle} onVer={setDetalleEnt} />
        </div>
      ) : <div ref={detalleRef} />}

      <div className="card">
        <h3>🧍 Progreso semanal</h3>
        <Muneco />
      </div>

      <div className="card">
        <h3>💪 Series por parte corporal — últimos 30 días</h3>
        <Partes />
      </div>

      <div className="card">
        <h3>⚖️ Comparativa con mes anterior</h3>
        <Comparativa mk={mk} />
      </div>

      <div className="card">
        <h3>🏆 Estrellas conseguidas este mes</h3>
        <EstrellasMes mk={mk} />
      </div>

      <EntrenamientoDetail ent={detalleEnt} onClose={() => setDetalleEnt(null)} />
    </>
  )
}

function Grid({ mk, onDay }) {
  const { data } = useData()
  const [y, m] = mk.split("-").map(Number)
  const primerDia = new Date(y, m - 1, 1)
  const offset = (primerDia.getDay() + 6) % 7
  const diasMes = new Date(y, m, 0).getDate()
  const hoy = today()

  const porDia = {}
  const baileDia = {}
  const noSnackDia = {}
  for (const ent of data.entrenamientos) {
    if (!ent.fecha.startsWith(mk)) continue
    porDia[ent.fecha] = (porDia[ent.fecha] || 0) + 1
    if (incluyeBaile(ent)) baileDia[ent.fecha] = true
    if (!esSnack(ent)) noSnackDia[ent.fecha] = true
  }

  const celdas = []
  ;["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].forEach(d => {
    celdas.push(<div key={"dow" + d} className="cal-dow">{d}</div>)
  })
  for (let i = 0; i < offset; i++) celdas.push(<div key={"e" + i} className="cal-day empty" />)

  for (let d = 1; d <= diasMes; d++) {
    const fecha = `${mk}-${String(d).padStart(2, "0")}`
    const esHoy = fecha === hoy
    const count = porDia[fecha] || 0
    celdas.push(
      <div
        key={fecha}
        className={"cal-day" + (esHoy ? " today" : "") + (count ? " workout" : "") + (baileDia[fecha] ? " dance" : "") + (count && !noSnackDia[fecha] ? " snack" : "")}
        onClick={() => count && onDay(fecha)}
      >
        <span>{d}</span>
        {count ? <><span className="cal-dot" /><span className="cal-count">{count}</span></> : null}
      </div>
    )
  }

  const totalCeldas = celdas.length
  const trailing = (7 - (totalCeldas % 7)) % 7
  for (let i = 0; i < trailing; i++) celdas.push(<div key={"t" + i} className="cal-day empty" />)

  return <div className="cal-grid">{celdas}</div>
}

function Comparativa({ mk }) {
  const { data } = useData()
  const prev = prevMonthKey(mk)
  const act = statsMes(data.entrenamientos, mk)
  const ant = statsMes(data.entrenamientos, prev)

  const filas = [
    { label: "Sesiones", valor: act.sesiones, anterior: ant.sesiones, fmt: v => v },
    { label: "Volumen total", valor: act.volumen, anterior: ant.volumen, fmt: v => formatNum(v) },
    { label: "Repeticiones totales", valor: act.reps, anterior: ant.reps, fmt: v => formatNum(v) },
    { label: "Series totales", valor: act.series, anterior: ant.series, fmt: v => formatNum(v) },
    { label: "Ejercicios distintos", valor: act.ejercicios, anterior: ant.ejercicios, fmt: v => v }
  ]

  if (!act.sesiones && !ant.sesiones) {
    return <div className="empty">Sin entrenamientos este mes ni el anterior.</div>
  }

  return (
    <div className="comp-grid">
      {filas.map(f => {
        const delta = f.valor - f.anterior
        const pct = f.anterior ? Math.round((delta / f.anterior) * 100) : (f.valor ? 100 : 0)
        const cls = delta > 0 ? "up" : delta < 0 ? "down" : "neutral"
        const arrow = delta > 0 ? "▲" : delta < 0 ? "▼" : "•"
        return (
          <div key={f.label} className="comp-card">
            <div className="label">{f.label}</div>
            <div className="value">{f.fmt(f.valor)}</div>
            <div className={"delta " + cls}>{arrow} {pct}% <span className="muted" style={{ fontWeight: 400 }}>vs {monthLabel(prev)}</span></div>
          </div>
        )
      })}
    </div>
  )
}

function EstrellasMes({ mk }) {
  const { data } = useData()
  const todas = []
  data.entrenamientos
    .filter(e => e.fecha.startsWith(mk))
    .forEach(ent => (ent.estrellas || []).forEach(s => todas.push({ ...s, fecha: ent.fecha })))

  if (!todas.length) {
    return <div className="empty"><span className="big">⭐</span>Ningún récord este mes. ¡A por más!</div>
  }
  return (
    <div className="record-list">
      {todas.map((s, i) => (
        <div key={i} className="record-row">
          <span className="record-name"><span className="star">⭐</span> {s.nombre}</span>
          <span className="badge badge-star">{s.tipo}</span>
        </div>
      ))}
    </div>
  )
}

/* ISO de hoy desplazado `dias` días */
function isoDesde(dias) {
  const d = new Date()
  d.setDate(d.getDate() + dias)
  return toISO(d)
}

function Partes() {
  const { data } = useData()
  const [sel, setSel] = useState(null)
  // Últimos 30 días incluyendo hoy: [hoy-29, mañana). Anterior: los 30 días previos.
  const fin = isoDesde(1), ini = isoDesde(-29), iniPrev = isoDesde(-59)
  const { total, items } = detallePartesRango(data.entrenamientos, ini, fin)
  const prev = detallePartesRango(data.entrenamientos, iniPrev, ini).total
  const conDatos = Object.values(total).some(v => v.series > 0)
  const periodo = `Últimos 30 días (${formatFecha(ini)} – ${formatFecha(today())})`

  if (!conDatos) {
    return <div className="empty"><span className="big">💪</span>Sin series registradas en los últimos 30 días.</div>
  }
  return (
    <>
      <Heptagon total={total} prev={prev} onParte={setSel} />
      <EjerciciosContabilizados parte={sel} items={sel ? items[sel] : null}
        periodo={periodo} onClose={() => setSel(null)} />
    </>
  )
}

function Muneco() {
  const { data } = useData()
  const { user } = useAuth()
  const [sel, setSel] = useState(null)
  const { ini, fin, total, items } = detallePartesSemana(data.entrenamientos)
  const domingo = parseDate(fin)
  domingo.setDate(domingo.getDate() - 1)
  const finISO = toISO(domingo)
  const periodo = `Semana ${formatFecha(ini)} – ${formatFecha(finISO)}`
  return (
    <>
      <p className="muted" style={{ fontSize: 12, marginBottom: 8 }}>
        {periodo}. Cada parte se colorea de rojo a verde según las series semanales recomendadas. Se reinicia cada lunes. Pulsa una parte para ver sus ejercicios.
      </p>
      <MurataBody total={total} sel={sel} onParte={setSel} variante={varianteMuneco(user)} />
      <EjerciciosContabilizados parte={sel} items={sel ? items[sel] : null}
        periodo={periodo} objetivo={sel ? OBJETIVO_SEMANAL[sel] : null} onClose={() => setSel(null)} />
    </>
  )
}

function DetalleDia({ fecha, onVer }) {
  const { data } = useData()
  const entrenamientos = data.entrenamientos.filter(e => e.fecha === fecha)

  if (!entrenamientos.length) {
    return (
      <>
        <h3>{formatFecha(fecha)}</h3>
        <div className="empty">Sin entrenamientos este día.</div>
      </>
    )
  }
  return (
    <>
      <h3>{formatFecha(fecha)} — {entrenamientos.length} sesión(es)</h3>
      {entrenamientos.map((ent, i) => {
        const seriesTot = ent.ejercicios.reduce((a, ex) => a + ex.series.length, 0)
        return (
          <div key={ent.id} className="history-item" onClick={() => onVer(ent)}>
            <div>
              <div className="date">{ent.nombre || `Sesión ${i + 1}`}</div>
              <div className="sub">
                {ent.ejercicios.length} ejercicios • {seriesTot} series
                {ent.estrellas?.length ? <> • <span className="star">{ent.estrellas.length} ⭐</span></> : ""}
              </div>
            </div>
            <span className="muted">Ver →</span>
          </div>
        )
      })}
    </>
  )
}