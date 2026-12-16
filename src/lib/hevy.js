/* ============================================================
   GymTrack — Importador de Hevy (CSV)
   Parser robusto, matching con el catálogo y mapeo de grupos.
   Funciones puras (sin DOM, sin Firebase): testables en Node.
   ============================================================ */

/* ---------- Parser CSV robusto (RFC4180: comillas, saltos de línea, `""`) ---------- */
export function parseCSV(str) {
  const rows = []
  let row = [], field = "", inQ = false
  for (let i = 0; i < str.length; i++) {
    const c = str[i]
    if (inQ) {
      if (c === '"') {
        if (str[i + 1] === '"') { field += '"'; i++ } else inQ = false
      } else field += c
    } else if (c === '"') inQ = true
    else if (c === ",") { row.push(field); field = "" }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && str[i + 1] === "\n") i++
      row.push(field); field = ""
      if (row.some(f => f.trim() !== "")) rows.push(row)
      row = []
    } else field += c
  }
  if (field !== "" || row.length) {
    row.push(field)
    if (row.some(f => f.trim() !== "")) rows.push(row)
  }
  return rows
}

/* ---------- Normalización de nombres ---------- */
export function norm(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

/* ---------- Fechas de Hevy: "29 jul 2026, 18:09" → '2026-07-29' ---------- */
const MESES = { ene: 0, feb: 1, mar: 2, abr: 3, may: 4, jun: 5, jul: 6, ago: 7, sep: 8, oct: 9, nov: 10, dic: 11 }
const pad = (n) => String(n).padStart(2, "0")

function parseHevyDate(str) {
  const m = String(str || "").trim().match(/^(\d{1,2})\s+([a-z]{3})\s+(\d{4})/i)
  if (!m) return null
  const mes = MESES[m[2].slice(0, 3).toLowerCase()]
  if (mes === undefined) return null
  const d = Number(m[1])
  if (!d || d > 31) return null
  return `${m[3]}-${pad(mes + 1)}-${pad(d)}`
}

/* "29 jul 2026, 18:09" → milisegundos (solo para restar inicio y fin) */
function parseHevyMs(str) {
  const m = String(str || "").trim().match(/^(\d{1,2})\s+([a-z]{3})[a-z.]*\s+(\d{4}),?\s+(\d{1,2}):(\d{2})/i)
  if (!m) return null
  const mes = MESES[m[2].toLowerCase()]
  if (mes === undefined) return null
  return Date.UTC(Number(m[3]), mes, Number(m[1]), Number(m[4]), Number(m[5]))
}

/* Duración de la sesión en segundos (fin − inicio), o null si no cuadra */
function duracionHevy(inicio, fin) {
  const a = parseHevyMs(inicio), b = parseHevyMs(fin)
  if (a == null || b == null) return null
  const seg = (b - a) / 1000
  return seg > 0 && seg <= 24 * 3600 ? seg : null
}

/* ---------- Mapeo Hevy → catálogo ---------- */
/* Título Hevy normalizado → nombre canónico del catálogo (reutiliza id/grupo/tipo) */
const SINONIMOS = {
  "press de banca": "Press de banca",
  "press de banca inclinado": "Press banca inclinado",
  "sentadilla": "Sentadilla",
  "sentadilla hack": "Sentadilla hack",
  "dominada": "Dominadas",
  "dominadas chin up": "Dominadas",
  "press militar de pie": "Press militar",
  "press de hombros": "Press militar",
  "sprint abdominal": "Sprint abdominal",
  "lu raises estatico": "LU raises",
  "extension de cuello acostado": "Extensión de cuello",
  "remo iso lateral": "Remo iso-lateral",
  "fondos": "Fondos",
  "flexiones": "Flexiones",
  "curl biceps": "Curl bíceps",
  "curl de biceps": "Curl bíceps",
  "prensa de piernas": "Prensa de piernas",
  "press de piernas": "Prensa de piernas",
  "elevacion laterales": "Elevaciones laterales",
  "extension de triceps": "Extensión de tríceps",
  "extension de triceps por encima de la cabeza": "Extensión de tríceps",
  "triceps con polea": "Extensión de tríceps",
  "triceps rope pushdown": "Extensión de tríceps",
  "empuje de cadera": "Empuje de cadera",
  "empuje de cadera technogym": "Empuje de cadera",
  "empuje de caderas": "Empuje de cadera",
  "impulso de cadera": "Empuje de cadera",
  "empuje de trineo": "Empuje de trineo",
  "boxeo": "Boxeo"
}

/* Título Hevy normalizado → { nombre, grupo } del catálogo para ejercicios nuevos */
const NUEVOS = {
  "escalada": { nombre: "Escalada", grupo: "cardio" },
  "levantamiento de piernas tumbado": { nombre: "Levantamiento de piernas tumbado", grupo: "core" },
  "zancadas caminando": { nombre: "Zancada", grupo: "pierna-anterior" },
  "zancada lateral": { nombre: "Zancada", grupo: "pierna-anterior" },
  "zancada": { nombre: "Zancada", grupo: "pierna-anterior" },
  "curl de piernas acostado": { nombre: "Curl de piernas acostado", grupo: "pierna-posterior" },
  "toque de pies abdominales": { nombre: "Toque de pies abdominales", grupo: "core" },
  "press de pecho iso lateral": { nombre: "Press de pecho iso-lateral", grupo: "pecho" },
  "mariposa": { nombre: "Mariposa", grupo: "pecho" },
  "vuelos posteriores": { nombre: "Vuelos posteriores", grupo: "espalda" },
  "curl por detras de la espalda": { nombre: "Curl por detrás de la espalda", grupo: "brazos" },
  "behind the back curl": { nombre: "Curl por detrás de la espalda", grupo: "brazos" },
  "curl de muneca palmas arriba": { nombre: "Curl de muñeca", grupo: "brazos" },
  "remo alto iso lateral": { nombre: "Remo alto iso-lateral", grupo: "espalda" },
  "encogimiento de hombros": { nombre: "Encogimiento de hombros", grupo: "brazos" },
  "rueda abdominal": { nombre: "Rueda abdominal", grupo: "core" },
  "curl invertido": { nombre: "Curl invertido", grupo: "brazos" },
  "remo con mancuerna": { nombre: "Remo con mancuerna", grupo: "espalda" },
  "tiron a la cara": { nombre: "Tirón a la cara", grupo: "brazos" },
  "glute ham raise": { nombre: "Glute ham raise", grupo: "pierna-posterior" },
  "press frances": { nombre: "Press francés", grupo: "brazos" },
  "extension de pierna": { nombre: "Extensión de pierna", grupo: "pierna-anterior" },
  "curl de biceps inclinado": { nombre: "Curl de bíceps inclinado", grupo: "brazos" },
  "jalon al pecho": { nombre: "Jalón al pecho", grupo: "espalda" },
  "remo invertido": { nombre: "Remo invertido", grupo: "espalda" },
  "preacher curl": { nombre: "Preacher curl", grupo: "brazos" },
  "remo en t": { nombre: "Remo en T", grupo: "espalda" },
  "elevacion de gemelos sentado": { nombre: "Elevación de gemelos", grupo: "pierna-posterior" },
  "elevacion de gemelos a una pierna": { nombre: "Elevación de gemelos", grupo: "pierna-posterior" },
  "extension de triceps de un brazo": { nombre: "Extensión de tríceps de un brazo", grupo: "brazos" },
  "abduccion de caderas": { nombre: "Abducción de caderas", grupo: "pierna-posterior" },
  "fondos en banco": { nombre: "Fondos en banco", grupo: "brazos" },
  "pesa con una mano": { nombre: "Pesa con una mano", grupo: "brazos" },
  "sentadilla bulgara": { nombre: "Sentadilla búlgara", grupo: "pierna-anterior" },
  "pastor quieto": { nombre: "Pastor quieto", grupo: "core" },
  "elevacion frontal": { nombre: "Elevación frontal", grupo: "brazos" },
  "remo sentado": { nombre: "Remo sentado", grupo: "espalda" },
  "arnold press": { nombre: "Arnold press", grupo: "brazos" },
  "curl martillo": { nombre: "Curl martillo", grupo: "brazos" },
  "elevacion de gemelos": { nombre: "Elevación de gemelos", grupo: "pierna-posterior" },
  "tibial anterior": { nombre: "Tibial anterior", grupo: "pierna-anterior" },
  "crunch con pausa": { nombre: "Crunch con pausa", grupo: "core" },
  "l sit": { nombre: "L-Sit", grupo: "core" },
  "press cerrado de triceps": { nombre: "Press cerrado de tríceps", grupo: "brazos" },
  "buenos dias": { nombre: "Buenos días", grupo: "pierna-posterior" },
  "toes to bar": { nombre: "Toes to bar", grupo: "core" },
  "oblicuos": { nombre: "Oblícuos", grupo: "core" },
  "peso muerto piernas rigidas": { nombre: "Peso muerto piernas rígidas", grupo: "pierna-posterior" }
}

/* Fallback por palabras clave para títulos no mapeados */
function adivinarGrupo(nombre) {
  const n = norm(nombre)
  const kw = [
    ["pecho", /press|mariposa|pectoral/],
    ["espalda", /remo|jalon|vuelos|dominada/],
    ["pierna-anterior", /sentadilla|zancada|prensa|pierna|gemelo|bulgara|abduccion/],
    ["pierna-posterior", /peso muerto|curl de pierna|glute|cadera|femoral/],
    ["brazos", /curl|triceps|biceps|hombro|arnold|frances|preacher|frontal|encogimiento|tiron/],
    ["core", /abdominal|rueda|plancha|core|pastor|levantamiento/],
    ["cardio", /correr|boxeo|escalada|sprint|trineo/]
  ]
  for (const [grupo, re] of kw) if (re.test(n)) return grupo
  return "brazos"
}

/* ---------- Parseo completo ---------- */
const NUEVO_PREFIX = "nuevo:"

const STOP = new Set(["de", "con", "el", "la", "los", "las", "en", "por", "y", "a", "al", "del"])

/* Coincidencia fuzzy por tokens: el nombre del catálogo debe caber en el título.
   P. ej. "Extension de triceps por encima de la cabeza (cable)" -> "Extensión de tríceps" */
function fuzzyMatch(tituloNorm, catalogo) {
  const tokens = tituloNorm.split(" ").filter(t => t.length >= 2 && !STOP.has(t))
  let mejor = null, mejorPunt = 0
  for (const ej of catalogo) {
    const ejNorm = norm(ej.nombre)
    const ejTokens = ejNorm.split(" ").filter(t => t.length >= 2 && !STOP.has(t))
    if (ejTokens.length < 2) continue
    const encajan = ejTokens.every(t => tokens.includes(t))
    if (encajan && ejTokens.length > mejorPunt) {
      mejor = ej; mejorPunt = ejTokens.length
    }
  }
  return mejor
}

/* CSV → { entrenamientos, ejerciciosNuevos, resumen }
   catalogo: array de ejercicios del usuario ({ id, nombre, grupo, tipo }) */
export function parseHevy(text, catalogo = []) {
  const rows = parseCSV(text)
  if (!rows.length) throw new Error("Archivo vacío")
  const header = rows[0].map(h => h.trim())
  const need = ["title", "start_time", "exercise_title", "set_index", "set_type", "weight_kg", "reps", "duration_seconds", "rpe"]
  for (const k of need) {
    if (!header.includes(k)) throw new Error(`Falta la columna "${k}" en el CSV.`)
  }
  const idx = {}
  header.forEach((c, i) => idx[c] = i)
  const body = rows.slice(1)

  // Catálogo indexado por nombre normalizado y por canónico resuelto
  const porNombre = new Map()
  for (const ej of catalogo) {
    porNombre.set(norm(ej.nombre), ej)
    porNombre.set(String(ej.nombre || "").toLowerCase(), ej)
  }

  const nuevos = new Map()      // clave normalizada → { nombre, grupo, tipo }
  const coincidenSet = new Set() // títulos Hevy (norm) que reutilizan catálogo

  // Resuelve un título Hevy → { ejercicioId, nombre, grupo, tipo, nuevo }
  function resolver(titulo) {
    const n = norm(titulo)
    const canon = SINONIMOS[n]
    if (canon) {
      const ej = porNombre.get(norm(canon)) || porNombre.get(canon.toLowerCase())
      if (ej) {
        coincidenSet.add(n)
        return { ejercicioId: ej.id, nombre: ej.nombre, grupo: ej.grupo || "", tipo: ej.tipo || "fuerza", nuevo: false }
      }
    }
    const directo = porNombre.get(n)
    if (directo) {
      coincidenSet.add(n)
      return { ejercicioId: directo.id, nombre: directo.nombre, grupo: directo.grupo || "", tipo: directo.tipo || "fuerza", nuevo: false }
    }
    const dato = NUEVOS[n]
    if (dato) {
      const clave = norm(dato.nombre)
      if (!nuevos.has(clave)) nuevos.set(clave, { ...dato, tipo: "fuerza" })
      return { ejercicioId: NUEVO_PREFIX + clave, nombre: dato.nombre, grupo: dato.grupo, tipo: "fuerza", nuevo: true }
    }
    const fuzzy = fuzzyMatch(n, catalogo)
    if (fuzzy) {
      coincidenSet.add(n)
      return { ejercicioId: fuzzy.id, nombre: fuzzy.nombre, grupo: fuzzy.grupo || "", tipo: fuzzy.tipo || "fuerza", nuevo: false }
    }
    // Fallback: adivinar grupo y crear
    const nombre = titulo.trim()
    const clave = norm(nombre)
    if (!nuevos.has(clave)) nuevos.set(clave, { nombre, grupo: adivinarGrupo(nombre), tipo: "fuerza" })
    return { ejercicioId: NUEVO_PREFIX + clave, nombre, grupo: nuevos.get(clave).grupo, tipo: "fuerza", nuevo: true }
  }

  // Agrupar filas por sesión (title + start_time)
  const sesiones = new Map()
  for (const r of body) {
    const key = `${r[idx.start_time] || ""}|${r[idx.title] || ""}`
    if (!sesiones.has(key)) sesiones.set(key, [])
    sesiones.get(key).push(r)
  }

  const entrenamientos = []
  for (const [key, filas] of sesiones) {
    const [start] = key.split("|")
    const fecha = parseHevyDate(start)
    if (!fecha) continue
    const nombre = (key.split("|")[1] || "Entrenamiento").trim() || "Entrenamiento"

    // Acumular series por ejercicio en orden de set_index
    const porEj = new Map()
    const filasOrd = [...filas].sort((a, b) => num_(a[idx.set_index]) - num_(b[idx.set_index]))
    for (const r of filasOrd) {
      if ((r[idx.set_type] || "normal").trim().toLowerCase() !== "normal") continue
      const res = resolver(r[idx.exercise_title] || "")
      let bloque = porEj.get(res.ejercicioId)
      if (!bloque) {
        bloque = { ejercicioId: res.ejercicioId, nombre: res.nombre, grupo: res.grupo, tipo: res.tipo, cardio: false, series: [] }
        porEj.set(res.ejercicioId, bloque)
      }
      const w = parseNum(r[idx.weight_kg]), reps = parseNum(r[idx.reps])
      const dur = parseNum(r[idx.duration_seconds]), dist = parseNum(r[idx.distance_km])
      let serie
      if (dur > 0 && reps === 0) {
        serie = { peso: Math.round((dur / 60) * 10) / 10, reps: 1 }
        bloque.cardio = true
        if (res.nuevo) {
          const dato = nuevos.get(res.ejercicioId.slice(NUEVO_PREFIX.length))
          if (dato && dato.tipo !== "cardio") dato.tipo = "cardio"
        }
      } else if (reps > 0) {
        serie = { peso: w, reps }
      } else if (dist > 0) {
        serie = { peso: 0, reps: 1 }
      } else {
        continue
      }
      const rpe = parseNum(r[idx.rpe])
      if (rpe > 0) serie.rpe = rpe
      bloque.series.push(serie)
    }

    const ejerciciosFinales = [...porEj.values()]
      .filter(b => b.series.length > 0)
      .map(b => ({ ...b, tipo: b.cardio ? "cardio" : b.tipo }))
    if (!ejerciciosFinales.length) continue

    entrenamientos.push({
      id: `hevy-${fecha}-${ejerciciosFinales.length}-${Math.abs(hash(start))}`,
      fecha,
      nombre,
      origen: "hevy",
      duracion: idx.end_time != null ? duracionHevy(start, filas[0][idx.end_time]) : null,
      ejercicios: ejerciciosFinales
    })
  }

  const ejerciciosNuevos = [...nuevos.entries()].map(([clave, d]) => ({
    clave,
    nombre: d.nombre,
    grupo: d.grupo,
    tipo: d.tipo
  }))

  const resumen = {
    sesiones: entrenamientos.length,
    filas: body.length,
    coinciden: coincidenSet.size,
    nuevos: ejerciciosNuevos.length
  }

  return { entrenamientos, ejerciciosNuevos, resumen }
}

function num_(v) { return Number(v) || 0 }
function parseNum(v) { const n = Number(String(v).trim()); return isNaN(n) ? 0 : n }
function hash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h }