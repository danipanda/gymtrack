import { useState } from 'react'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import { PARTES, formatFecha, formatNum, monthLabel, prevMonthKey, toISO } from '../lib/util'
import Heptagon from './charts/Heptagon'
import { colorRatio } from './charts/MurataBody'

/* Informes mensuales guardados (uno por mes cerrado, últimos 12 meses) */
export default function InformesMensuales() {
  const { informes, regenerarInforme } = useData()
  const toast = useToast()
  const [sel, setSel] = useState(null)
  const [regenerando, setRegenerando] = useState(false)

  if (!informes.length) {
    return <div className="empty"><span className="big">📑</span>Aún no hay informes. Se genera uno al cerrar cada mes con entrenamientos.</div>
  }

  const inf = informes.find(i => i.mes === sel) || informes[0]

  async function regenerar() {
    setRegenerando(true)
    const ok = await regenerarInforme(inf.mes)
    setRegenerando(false)
    if (ok) toast(`Informe de ${monthLabel(inf.mes)} actualizado ✓`)
  }

  return (
    <>
      <div className="informe-meses">
        {informes.map(i => (
          <button key={i.mes} type="button"
            className={"btn btn-sm " + (i.mes === inf.mes ? "btn-primary" : "btn-ghost")}
            onClick={() => setSel(i.mes)}>
            {monthLabel(i.mes)}
          </button>
        ))}
      </div>
      <Informe inf={inf} />
      <div className="informe-pie">
        <span className="muted">Guardado el {formatFecha(toISO(new Date(inf.generado)))}</span>
        <button className="btn btn-ghost btn-sm" disabled={regenerando} onClick={regenerar}>
          {regenerando ? "Actualizando…" : "↻ Regenerar con datos actuales"}
        </button>
      </div>
    </>
  )
}

function Delta({ act, ant }) {
  if (ant === undefined || ant === null) return null
  const delta = act - ant
  const pct = ant ? Math.round((delta / ant) * 100) : (act ? 100 : 0)
  const cls = delta > 0 ? "up" : delta < 0 ? "down" : "neutral"
  const arrow = delta > 0 ? "▲" : delta < 0 ? "▼" : "•"
  return <div className={"delta " + cls}>{arrow} {pct}%</div>
}

function Informe({ inf }) {
  const r = inf.resumen
  const p = inf.resumenPrev || {}
  const kpis = [
    { label: "Sesiones", v: r.sesiones, prev: p.sesiones },
    { label: "Días entrenados", v: r.diasEntrenados },
    { label: "Sesiones / semana", v: formatNum(r.sesionesSemana) },
    { label: "Series", v: r.series, prev: p.series },
    { label: "Repeticiones", v: formatNum(r.reps), raw: r.reps, prev: p.reps },
    { label: "Volumen (kg)", v: formatNum(r.volumen), raw: r.volumen, prev: p.volumen },
    { label: "Cardio (min)", v: formatNum(r.cardioMin), raw: r.cardioMin, prev: p.cardioMin },
    { label: "Sesiones con baile", v: r.sesionesBaile },
    { label: "Récords ⭐", v: r.estrellas }
  ]

  return (
    <div className="informe">
      <h4 className="informe-h">📊 Resumen — {monthLabel(inf.mes)} <span className="muted">(vs {monthLabel(prevMonthKey(inf.mes))})</span></h4>
      <div className="comp-grid">
        {kpis.map(k => (
          <div key={k.label} className="comp-card">
            <div className="label">{k.label}</div>
            <div className="value">{k.v}</div>
            {k.prev !== undefined && <Delta act={k.raw ?? k.v} ant={k.prev} />}
          </div>
        ))}
      </div>

      <h4 className="informe-h">💪 Series por parte corporal</h4>
      <Heptagon total={inf.partes} prev={inf.partesPrev} />

      <h4 className="informe-h">🎯 Objetivo semanal (media de series por semana)</h4>
      <div className="record-list">
        {PARTES.map(pt => {
          const o = inf.objetivo?.[pt.id]
          if (!o) return null
          return (
            <div key={pt.id} className="record-row obj-row">
              <span className="record-name">{pt.icono} {pt.nombre}</span>
              <span className="obj-bar"><i style={{ width: Math.min(o.pct, 100) + "%", background: colorRatio(o.pct / 100) }} /></span>
              <span className="muted obj-val">{formatNum(o.media)}/{o.objetivo} · {o.pct}%</span>
            </div>
          )
        })}
      </div>

      {inf.topEjercicios?.length ? (
        <>
          <h4 className="informe-h">🏋️ Ejercicios más trabajados</h4>
          <div className="record-list">
            {inf.topEjercicios.map((e, i) => (
              <div key={i} className="record-row">
                <span className="record-name">{i + 1}. {e.nombre}</span>
                <span className="muted">{e.series} series · {e.sesiones} ses. · {formatNum(e.volumen)} {e.tipo === "cardio" ? "min" : "kg"}</span>
              </div>
            ))}
          </div>
        </>
      ) : null}

      {inf.mejores1RM?.length ? (
        <>
          <h4 className="informe-h">🔝 Mejores 1RM del mes</h4>
          <div className="record-list">
            {inf.mejores1RM.map((e, i) => (
              <div key={i} className="record-row">
                <span className="record-name">{e.nombre}</span>
                <span className="badge">{formatNum(e.mejor1RM)} kg</span>
              </div>
            ))}
          </div>
        </>
      ) : null}

      {inf.estrellas?.length ? (
        <>
          <h4 className="informe-h">⭐ Récords conseguidos</h4>
          <div className="record-list">
            {inf.estrellas.map((s, i) => (
              <div key={i} className="record-row">
                <span className="record-name"><span className="star">⭐</span> {s.nombre}</span>
                <span className="muted">{s.tipo} · {formatFecha(s.fecha)}</span>
              </div>
            ))}
          </div>
        </>
      ) : null}
    </div>
  )
}
