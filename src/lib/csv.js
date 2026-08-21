/* ============================================================
   GymTrack — Descarga de archivos (CSV / JSON)
   ============================================================ */
import { calc1RM, esCardio, formatNum, num } from './util'

export function downloadCSV(filename, rows) {
  const csv = rows
    .map(r => r.map(c => {
      const s = String(c ?? "")
      return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
    }).join(";"))
    .join("\r\n")
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export function downloadJSON(filename, dataStr) {
  const blob = new Blob([dataStr], { type: "application/json;charset=utf-8;" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

/* Filas CSV de un entrenamiento concreto */
export function filasCSV(ent) {
  const allCardio = ent.ejercicios.length > 0 && ent.ejercicios.every(x => esCardio(x.tipo))
  const hdr = allCardio
    ? ["Fecha", "Sesión", "Ejercicio", "Grupo", "Serie", "Tiempo (min)", "Reps", "Tiempo total (min)", "RPE"]
    : ["Fecha", "Sesión", "Ejercicio", "Grupo", "Serie", "Peso (kg)", "Reps", "Volumen (kg)", "1RM (kg)", "RPE"]
  const filas = [hdr]
  for (const ex of ent.ejercicios) {
    const cardio = esCardio(ex.tipo)
    ex.series.forEach((s, i) => {
      const rpe = num(s.rpe) >= 5 ? num(s.rpe) : ""
      if (allCardio) {
        filas.push([ent.fecha, ent.nombre || "Sesión", ex.nombre, ex.grupo || "", i + 1, formatNum(s.peso), formatNum(s.reps), formatNum(num(s.peso) * num(s.reps)), rpe])
      } else {
        filas.push([ent.fecha, ent.nombre || "Sesión", ex.nombre, ex.grupo || "", i + 1, formatNum(s.peso), formatNum(s.reps), formatNum(num(s.peso) * num(s.reps)), cardio ? "" : formatNum(calc1RM(s.peso, s.reps)), rpe])
      }
    })
    const exStars = (ent.estrellas || []).filter(s => s.ejercicioId === ex.ejercicioId || s.nombre === ex.nombre)
    if (exStars.length) {
      const pad = new Array(hdr.length - 3).fill("")
      filas.push(["", "", `⭐ ${ex.nombre}: ${exStars.map(s => `${s.tipo} ${formatNum(s.valor)} ${s.tipo === "1RM" ? "kg" : "min"}`).join("; ")}`, ...pad])
    }
  }
  return filas
}