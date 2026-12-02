/* ============================================================
   GymTrack — Informes mensuales
   Una "foto" de cada mes cerrado: series por parte corporal,
   resumen, cumplimiento del objetivo semanal, top ejercicios,
   mejores 1RM y récords. Se guardan en users/{uid}/informes/{YYYY-MM}.
   ============================================================ */
import { OBJETIVO_SEMANAL, PARTES, esCardio, monthKey, num, prevMonthKey } from './util'
import { detallePartes, incluyeBaile, statsEntrenamientoEjercicio, statsMes } from './store'

export const INFORME_VERSION = 1
export const MESES_HISTORICO = 12

/* Meses cerrados que deben tener informe: los últimos 12 sin contar el actual */
export function mesesObjetivo(hoy = new Date()) {
  const meses = []
  for (let i = MESES_HISTORICO; i >= 1; i--) {
    meses.push(monthKey(new Date(hoy.getFullYear(), hoy.getMonth() - i, 1)))
  }
  return meses
}

/* statsMes + volumen separado: kg de fuerza y minutos de cardio */
function resumenMes(entrenamientos, mk) {
  const r = statsMes(entrenamientos, mk)
  let kg = 0, min = 0
  for (const ent of entrenamientos) {
    if (!ent.fecha.startsWith(mk)) continue
    for (const ex of ent.ejercicios) {
      const v = ex.series.reduce((a, s) => a + num(s.peso) * num(s.reps), 0)
      if (esCardio(ex.tipo)) min += v; else kg += v
    }
  }
  return { ...r, volumen: Math.round(kg * 10) / 10, cardioMin: Math.round(min * 10) / 10 }
}

function diasDelMes(mk) {
  const [y, m] = mk.split("-").map(Number)
  return new Date(y, m, 0).getDate()
}

/* Genera el informe de un mes ('2026-08'). Devuelve null si no hubo entrenos. */
export function generarInforme(entrenamientos, mk) {
  const delMes = entrenamientos.filter(e => e.fecha.startsWith(mk))
  if (!delMes.length) return null

  const prevMk = prevMonthKey(mk)
  const resumen = resumenMes(entrenamientos, mk)
  const resumenPrev = resumenMes(entrenamientos, prevMk)
  const { total: partes } = detallePartes(entrenamientos, e => e.fecha.startsWith(mk))
  const { total: partesPrev } = detallePartes(entrenamientos, e => e.fecha.startsWith(prevMk))

  const semanas = diasDelMes(mk) / 7
  const diasEntrenados = new Set(delMes.map(e => e.fecha)).size

  // Cumplimiento del objetivo semanal (media de series por semana vs recomendado)
  const objetivo = {}
  PARTES.forEach(p => {
    const obj = OBJETIVO_SEMANAL[p.id] || 0
    const media = Math.round((partes[p.id].series / semanas) * 10) / 10
    objetivo[p.id] = { media, objetivo: obj, pct: obj ? Math.round((media / obj) * 100) : 0 }
  })

  // Ejercicios: series totales, volumen y mejor 1RM del mes
  const porEj = new Map()
  const estrellas = []
  for (const ent of delMes) {
    for (const ex of ent.ejercicios) {
      const stats = statsEntrenamientoEjercicio(ent, ex)
      if (!stats) continue
      const key = ex.ejercicioId || ex.nombre
      const cur = porEj.get(key) || { nombre: ex.nombre, tipo: ex.tipo || "fuerza", series: 0, volumen: 0, sesiones: 0, mejor1RM: 0 }
      cur.series += ex.series.length
      cur.volumen += stats.volumen
      cur.sesiones++
      cur.mejor1RM = Math.max(cur.mejor1RM, stats.best1RM)
      porEj.set(key, cur)
    }
    for (const s of ent.estrellas || []) estrellas.push({ nombre: s.nombre, tipo: s.tipo, fecha: ent.fecha })
  }
  const ejercicios = [...porEj.values()]
  const redondea = (o) => ({ ...o, volumen: Math.round(o.volumen * 10) / 10, mejor1RM: Math.round(o.mejor1RM * 10) / 10 })
  const topEjercicios = [...ejercicios].sort((a, b) => b.series - a.series || b.volumen - a.volumen).slice(0, 5).map(redondea)
  const mejores1RM = ejercicios.filter(e => !esCardio(e.tipo) && e.mejor1RM > 0)
    .sort((a, b) => b.mejor1RM - a.mejor1RM).slice(0, 5).map(redondea)

  return {
    id: mk,
    mes: mk,
    version: INFORME_VERSION,
    generado: new Date().toISOString(),
    resumen: {
      ...resumen,
      diasEntrenados,
      sesionesBaile: delMes.filter(incluyeBaile).length,
      sesionesSemana: Math.round((resumen.sesiones / semanas) * 10) / 10,
      estrellas: estrellas.length
    },
    resumenPrev,
    partes,
    partesPrev,
    objetivo,
    topEjercicios,
    mejores1RM,
    estrellas
  }
}

/* Informes que faltan entre los meses objetivo (solo meses con entrenos) */
export function informesPendientes(entrenamientos, existentes, hoy = new Date()) {
  const tiene = new Set(existentes.map(i => i.mes))
  const nuevos = []
  for (const mk of mesesObjetivo(hoy)) {
    if (tiene.has(mk)) continue
    const inf = generarInforme(entrenamientos, mk)
    if (inf) nuevos.push(inf)
  }
  return nuevos
}
