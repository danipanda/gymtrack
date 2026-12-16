/* ============================================================
   GymTrack — Utilidades puras (sin DOM)
   ============================================================ */

export const PARTES = [
  { id: "brazos", nombre: "Brazos", icono: "💪" },
  { id: "espalda", nombre: "Espalda", icono: "🎽" },
  { id: "pecho", nombre: "Pecho", icono: "🫁" },
  { id: "pierna-anterior", nombre: "Pierna anterior", icono: "🦵" },
  { id: "pierna-posterior", nombre: "Pierna posterior", icono: "🍑" },
  { id: "cardio", nombre: "Cardio", icono: "🏃" },
  { id: "core", nombre: "Core", icono: "🧱" }
]

export function parteById(id) {
  return PARTES.find(p => p.id === id) || { id, nombre: id, icono: "🏷️" }
}

/* Mínimo volumen efectivo semanal (series de trabajo por grupo muscular) */
export const MEV = {
  pecho: 10,
  espalda: 12,
  "pierna-anterior": 10,
  "pierna-posterior": 10,
  brazos: 8,
  core: 6
}

/* Objetivo semanal de series por parte (muñeco). Cardio: 12/mes ≈ 3/semana */
export const OBJETIVO_SEMANAL = { ...MEV, cardio: 3 }

export function mevDe(grupo) { return MEV[grupo] ?? null; }

export function esCardio(tipo) { return tipo === "cardio"; }

export function unidadDe(tipo) { return esCardio(tipo) ? "min" : "kg"; }

/* 1RM según Epley: peso * (1 + reps/30). Con 1 rep el 1RM es el propio peso. */
export function calc1RM(peso, reps) {
  const p = num(peso), r = num(reps)
  if (p <= 0 || r <= 0) return 0
  return r === 1 ? p : p * (1 + r / 30)
}

export function calcVolumen(series) {
  return (series || []).reduce((acc, s) => acc + num(s.peso) * num(s.reps), 0)
}

export function pad(n) { return String(n).padStart(2, "0") }

/* '2026-08-14' -> Date (local) */
export function parseDate(str) {
  const [y, m, d] = str.split("-").map(Number)
  return new Date(y, m - 1, d)
}

/* Date -> 'YYYY-MM-DD' (local) */
export function toISO(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function today() { return toISO(new Date()) }

export function monthLabel(mk) {
  const [y, m] = mk.split("-").map(Number)
  const meses = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"]
  return `${meses[m - 1]} ${y}`
}

export function monthKey(date) { return `${date.getFullYear()}-${pad(date.getMonth() + 1)}` }

export function monthKeyOfISO(iso) { return iso.slice(0, 7) }

export function prevMonthKey(mk) {
  const [y, m] = mk.split("-").map(Number)
  return monthKey(new Date(y, m - 2, 1))
}

export function formatFecha(iso) {
  const d = parseDate(iso)
  const dias = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"]
  return `${dias[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`
}

export function formatNum(n) {
  if (n === null || n === undefined || isNaN(n)) return "0"
  return Number(n).toLocaleString("es-ES", { maximumFractionDigits: 1 })
}

export function num(v) { return Number(v) || 0 }

/* Duración guardada (segundos) → "45 min" / "1 h 05 min" */
export function formatDuracion(seg) {
  const min = Math.round(num(seg) / 60)
  if (min < 60) return `${min} min`
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")} min`
}

/* Reloj H:MM:SS / M:SS a partir de milisegundos */
export function formatReloj(ms) {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, ss = String(s % 60).padStart(2, "0")
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`
}

/* Cronómetro de la sesión: { acumulado: ms, desde: timestamp | null (pausado) } */
export function cronoTranscurrido(crono, ahora = Date.now()) {
  if (!crono) return 0
  return num(crono.acumulado) + (crono.desde ? Math.max(0, ahora - crono.desde) : 0)
}

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

/* Límites de la semana actual (lunes 00:00 → lunes siguiente) como ISO */
export function semanaActual() {
  const hoy = new Date()
  const lunes = (hoy.getDay() + 6) % 7
  const ini = new Date(hoy)
  ini.setDate(hoy.getDate() - lunes)
  const fin = new Date(ini)
  fin.setDate(ini.getDate() + 7)
  return { ini: toISO(ini), fin: toISO(fin) }
}

/* Series de un grupo muscular hechas en una semana concreta */
export function seriesSemanaEntrenamientos(entrenamientos, grupo, ini, fin) {
  if (!grupo) return 0
  let n = 0
  for (const ent of entrenamientos) {
    if (ent.fecha >= ini && ent.fecha < fin) {
      for (const ex of ent.ejercicios) if (ex.grupo === grupo) n += ex.series.length
    }
  }
  return n
}

/* Reducción de imagen a dataURL (para guardar foto en Firestore) */
export function resizeImage(file, maxW = 1024, quality = 0.75) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error("No se pudo leer el archivo"))
    reader.onload = (e) => {
      const img = new Image()
      img.onerror = () => reject(new Error("Archivo de imagen no válido"))
      img.onload = () => {
        const scale = Math.min(1, maxW / img.width)
        const canvas = document.createElement("canvas")
        canvas.width = Math.round(img.width * scale)
        canvas.height = Math.round(img.height * scale)
        const ctx = canvas.getContext("2d")
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL("image/jpeg", quality))
      }
      img.src = e.target.result
    }
    reader.readAsDataURL(file)
  })
}