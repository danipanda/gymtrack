/* ============================================================
   GymTrack — Cálculos sobre los datos (sin estado, sin DOM)
   ============================================================ */
import { calc1RM, esCardio, num, semanaActual, seriesSemanaEntrenamientos, PARTES } from './util'

/* Stats de un ejercicio dentro de un entrenamiento */
export function statsEntrenamientoEjercicio(ent, ex) {
  const series = ex.series || []
  if (!series.length) return null
  const cardio = esCardio(ex.tipo)
  const best1RM = cardio ? 0 : Math.max(...series.map(s => calc1RM(s.peso, s.reps)))
  const volumen = series.reduce((acc, s) => acc + num(s.peso) * num(s.reps), 0)
  const reps = series.reduce((acc, s) => acc + s.reps, 0)
  return { best1RM, volumen, reps, repsPorSerie: series.length ? reps / series.length : 0 }
}

/* Mejores registros históricos ignorando un entrenamiento concreto */
export function getHistoricalBest(entrenamientos, excluirId = null) {
  const records = {}
  for (const ent of entrenamientos) {
    if (excluirId && ent.id === excluirId) continue
    for (const ex of ent.ejercicios) {
      const key = ex.ejercicioId || ex.nombre
      const stats = statsEntrenamientoEjercicio(ent, ex)
      if (!stats) continue
      if (!records[key]) records[key] = { mejor1RM: 0, mejorVolumen: 0 }
      records[key].mejor1RM = Math.max(records[key].mejor1RM, stats.best1RM)
      records[key].mejorVolumen = Math.max(records[key].mejorVolumen, stats.volumen)
    }
  }
  return records
}

/* Récords históricos (mejor 1RM y mejor volumen) por ejercicio */
export function computeRecords(entrenamientos) {
  const records = {}
  for (const ent of entrenamientos) {
    for (const ex of ent.ejercicios) {
      const key = ex.ejercicioId || ex.nombre
      const stats = statsEntrenamientoEjercicio(ent, ex)
      if (!stats) continue
      if (!records[key]) records[key] = { mejor1RM: null, mejorVolumen: null }
      const rec = records[key]
      if (!rec.mejor1RM || stats.best1RM > rec.mejor1RM.valor) {
        rec.mejor1RM = { valor: stats.best1RM, fecha: ent.fecha, entrenamientoId: ent.id }
      }
      if (!rec.mejorVolumen || stats.volumen > rec.mejorVolumen.valor) {
        rec.mejorVolumen = { valor: stats.volumen, fecha: ent.fecha, entrenamientoId: ent.id }
      }
    }
  }
  return records
}

/* Series de un grupo hechas esta semana (lunes a domingo) */
export function seriesSemana(entrenamientos, grupo) {
  const { ini, fin } = semanaActual()
  return seriesSemanaEntrenamientos(entrenamientos, grupo, ini, fin)
}

/* Ejercicios que aparecen en algún entrenamiento guardado */
export function ejerciciosConDatos(entrenamientos) {
  const map = new Map()
  for (const ent of entrenamientos) {
    for (const ex of ent.ejercicios) {
      const key = ex.ejercicioId || ex.nombre
      if (!map.has(key)) map.set(key, { key, nombre: ex.nombre, tipo: ex.tipo || "fuerza" })
    }
  }
  return [...map.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))
}

/* Ejercicios con nº de sesiones en las que aparecen, ordenados de mayor a menor
   frecuencia (desempate alfabético). Para la vista Progreso. */
export function ejerciciosConFrecuencia(entrenamientos) {
  const map = new Map()
  for (const ent of entrenamientos) {
    const vistos = new Set()
    for (const ex of ent.ejercicios) {
      const key = ex.ejercicioId || ex.nombre
      if (vistos.has(key)) continue
      vistos.add(key)
      if (!map.has(key)) map.set(key, { key, nombre: ex.nombre, tipo: ex.tipo || "fuerza", sesiones: 0 })
      map.get(key).sesiones++
    }
  }
  return [...map.values()].sort((a, b) =>
    b.sesiones - a.sesiones || a.nombre.localeCompare(b.nombre, "es"))
}

/* Parte corporal de un ejercicio: su grupo si es válido; si no, cardio
   para ejercicios de tipo cardio y core para el resto. */
export function parteDe(ex) {
  if (PARTES.some(p => p.id === ex.grupo)) return ex.grupo
  return esCardio(ex.tipo) ? "cardio" : "core"
}

/* Series, volumen y ejercicios contabilizados por parte corporal para los
   entrenamientos que cumplan `filtro(ent)`. */
export function detallePartes(entrenamientos, filtro) {
  const total = {}
  const items = {}
  PARTES.forEach(p => { total[p.id] = { series: 0, volumen: 0 }; items[p.id] = [] })
  for (const ent of entrenamientos) {
    if (!filtro(ent)) continue
    for (const ex of ent.ejercicios) {
      const stats = statsEntrenamientoEjercicio(ent, ex)
      if (!stats) continue
      const parte = parteDe(ex)
      const series = (ex.series || []).length
      total[parte].series += series
      total[parte].volumen += stats.volumen
      items[parte].push({ fecha: ent.fecha, entId: ent.id, nombre: ex.nombre, tipo: ex.tipo || "fuerza", series, volumen: stats.volumen })
    }
  }
  for (const id in items) items[id].sort((a, b) => b.fecha.localeCompare(a.fecha))
  return { total, items }
}

/* Series y volumen de cada parte corporal en un mes ('2026-08') */
export function volumenPartesMes(entrenamientos, mk) {
  return detallePartes(entrenamientos, ent => ent.fecha.startsWith(mk)).total
}

/* Detalle por parte corporal de un mes */
export function detallePartesMes(entrenamientos, mk) {
  return detallePartes(entrenamientos, ent => ent.fecha.startsWith(mk))
}

/* Detalle por parte corporal de un rango de días [ini, fin) en ISO */
export function detallePartesRango(entrenamientos, ini, fin) {
  return detallePartes(entrenamientos, ent => ent.fecha >= ini && ent.fecha < fin)
}

/* Detalle por parte corporal de la semana actual (lunes → domingo) */
export function detallePartesSemana(entrenamientos) {
  const { ini, fin } = semanaActual()
  return { ini, fin, ...detallePartes(entrenamientos, ent => ent.fecha >= ini && ent.fecha < fin) }
}

/* Snacks de movimiento: mini-entrenamientos predefinidos de una serie */
export const SNACKS = [
  { id: "ex-snack-flexiones", nombre: "Flexiones", grupo: "pecho", reps: 10 },
  { id: "ex-snack-sentadillas", nombre: "Sentadillas", grupo: "pierna-anterior", reps: 15 },
  { id: "ex-snack-abdominales", nombre: "Abdominales", grupo: "core", reps: 15 },
  { id: "ex-snack-molino", nombre: "Hombros de molino", grupo: "brazos", reps: 20 }
]

/* ¿Es un snack de movimiento? */
export function esSnack(ent) {
  return !!ent.snack
}

/* ¿El entrenamiento incluye baile? */
export function incluyeBaile(ent) {
  return (ent.ejercicios || []).some(ex =>
    ex.ejercicioId === "ex-baile" || /baile/i.test(ex.nombre || ""))
}

/* Construye una rutina (plantilla) a partir de un entrenamiento guardado.
   Devuelve { items, omitidos } — omitidos = ejercicios que no están en el catálogo. */
export function rutinaDesdeEntrenamiento(ent, catalogo) {
  const items = []
  const omitidos = []
  for (const ex of ent.ejercicios || []) {
    const ej = catalogo.find(e => e.id === ex.ejercicioId) ||
      catalogo.find(e => e.nombre.toLowerCase() === (ex.nombre || "").toLowerCase())
    if (!ej) { omitidos.push(ex.nombre); continue }
    const series = (ex.series || []).length || 1
    const reps = Math.max(1, Math.round(num(ex.series?.[0]?.reps)) || 10)
    items.push({ ejercicioId: ej.id, series, reps })
  }
  return { items, omitidos }
}

/* Uso de un ejercicio: nº de sesiones que lo usan y última fecha */
export function usoEjercicio(entrenamientos, ejercicioId) {
  let sesiones = 0, ultima = null
  for (const ent of entrenamientos) {
    if (ent.ejercicios.some(ex => ex.ejercicioId === ejercicioId)) {
      sesiones++
      if (!ultima || ent.fecha > ultima) ultima = ent.fecha
    }
  }
  return { sesiones, ultima }
}

export function statsMes(entrenamientos, mk) {
  const stats = { sesiones: 0, volumen: 0, reps: 0, series: 0, ejercicios: 0 }
  const ejSet = new Set()
  for (const ent of entrenamientos) {
    if (!ent.fecha.startsWith(mk)) continue
    stats.sesiones++
    for (const ex of ent.ejercicios) {
      ejSet.add(ex.ejercicioId || ex.nombre)
      stats.series += ex.series.length
      for (const s of ex.series) {
        stats.volumen += num(s.peso) * num(s.reps)
        stats.reps += num(s.reps)
      }
    }
  }
  stats.ejercicios = ejSet.size
  return stats
}