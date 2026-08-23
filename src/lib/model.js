/* ============================================================
   GymTrack — Modelo de datos, migración e IDs
   ============================================================ */
import { PARTES } from './util'

const MAPA_GRUPOS = {
  "Pecho": "pecho", "Hombro": "brazos", "Hombros": "brazos", "Pierna": "pierna-anterior",
  "Espalda": "espalda", "Bíceps": "brazos", "Biceps": "brazos", "Tríceps": "brazos",
  "Triceps": "brazos", "Antebrazo": "brazos", "Core": "core", "Cardio": "cardio"
}

export const SCHEMA_VERSION = 4

/* Tiempo de descanso por defecto según grupo muscular (en segundos) */
const DESCANSO_DEFAULT = {
  pecho: 150, espalda: 150, "pierna-anterior": 150, "pierna-posterior": 150,
  brazos: 90, core: 90, cardio: 90
}

export function descansoDefault(grupo) {
  return DESCANSO_DEFAULT[grupo] ?? 120
}

export function defaultEjercicios() {
  return [
    { id: "ex-pressbanca", nombre: "Press de banca", grupo: "pecho", tipo: "fuerza", descanso: 150 },
    { id: "ex-press-hombro", nombre: "Press militar", grupo: "brazos", tipo: "fuerza", descanso: 150 },
    { id: "ex-sentadilla", nombre: "Sentadilla", grupo: "pierna-anterior", tipo: "fuerza", descanso: 150 },
    { id: "ex-peso-muerto", nombre: "Peso muerto", grupo: "pierna-posterior", tipo: "fuerza", descanso: 150 },
    { id: "ex-dominadas", nombre: "Dominadas", grupo: "espalda", tipo: "fuerza", descanso: 150 },
    { id: "ex-curl-biceps", nombre: "Curl bíceps", grupo: "brazos", tipo: "fuerza", descanso: 90 },
    { id: "ex-fondos", nombre: "Fondos", grupo: "brazos", tipo: "fuerza", descanso: 120 },
    { id: "ex-prensa", nombre: "Prensa de piernas", grupo: "pierna-anterior", tipo: "fuerza", descanso: 150 },
    { id: "ex-boxeo", nombre: "Boxeo", grupo: "cardio", tipo: "cardio", descanso: 90 },
    { id: "ex-correr", nombre: "Correr", grupo: "cardio", tipo: "cardio", descanso: 90 },
    { id: "ex-empuje-cadera", nombre: "Empuje de cadera", grupo: "pierna-posterior", tipo: "fuerza", descanso: 120 },
    { id: "ex-empuje-trineo", nombre: "Empuje de trineo", grupo: "pierna-anterior", tipo: "fuerza", descanso: 150 },
    { id: "ex-sentadilla-hack", nombre: "Sentadilla hack", grupo: "pierna-anterior", tipo: "fuerza", descanso: 150 },
    { id: "ex-sprint-abdominal", nombre: "Sprint abdominal", grupo: "core", tipo: "fuerza", descanso: 90 },
    { id: "ex-lu-raises", nombre: "LU raises", grupo: "brazos", tipo: "fuerza", descanso: 90 },
    { id: "ex-extension-cuello", nombre: "Extensión de cuello", grupo: "core", tipo: "fuerza", descanso: 90 },
    { id: "ex-curls-antebrazo", nombre: "Curls de antebrazo", grupo: "brazos", tipo: "fuerza", descanso: 90 },
    { id: "ex-remo-iso", nombre: "Remo iso-lateral", grupo: "espalda", tipo: "fuerza", descanso: 120 },
    { id: "ex-fondos-paralelas", nombre: "Fondos en paralelas", grupo: "brazos", tipo: "fuerza", descanso: 120 },
    { id: "ex-flexiones", nombre: "Flexiones", grupo: "pecho", tipo: "fuerza", descanso: 120 },
    { id: "ex-press-banca-inclinado", nombre: "Press banca inclinado", grupo: "pecho", tipo: "fuerza", descanso: 150 },
    { id: "ex-elevaciones-laterales", nombre: "Elevaciones laterales", grupo: "brazos", tipo: "fuerza", descanso: 90 },
    { id: "ex-extension-triceps", nombre: "Extensión de tríceps", grupo: "brazos", tipo: "fuerza", descanso: 90 },
    { id: "ex-baile", nombre: "Baile", grupo: "cardio", tipo: "cardio", tiempoDefecto: 75, descanso: 90 }
  ]
}

export function defaultData() {
  return { schemaVersion: SCHEMA_VERSION, ejercicios: defaultEjercicios(), rutinas: [], entrenamientos: [], records: {} }
}

export function uid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID()
  }
  return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8)
}

function migrar(data, versionOriginal) {
  if ((versionOriginal || 1) < 3) {
    const def = defaultData()
    const ids = new Set(data.ejercicios.map(e => e.id))
    const names = new Set(data.ejercicios.map(e => e.nombre.toLowerCase()))
    for (const d of def.ejercicios) {
      if (!ids.has(d.id) && !names.has(d.nombre.toLowerCase())) {
        data.ejercicios.push(d)
        ids.add(d.id)
        names.add(d.nombre.toLowerCase())
      }
    }
    data.schemaVersion = 3
  }

  if ((versionOriginal || 1) < 4) {
    data.ejercicios = data.ejercicios.filter(e => e.id !== "ex-remo")
    data.schemaVersion = 4
  }

  for (const ej of data.ejercicios) {
    if (!ej.tipo) ej.tipo = "fuerza"
    if (ej.grupo) {
      const m = MAPA_GRUPOS[ej.grupo]
      if (m) ej.grupo = m
      else if (!PARTES.some(p => p.id === ej.grupo)) ej.grupo = "core"
    }
  }
  for (const ent of data.entrenamientos) {
    for (const ex of (ent.ejercicios || [])) {
      if (ex.grupo) {
        const m = MAPA_GRUPOS[ex.grupo]
        if (m) ex.grupo = m
        else if (!PARTES.some(p => p.id === ex.grupo)) ex.grupo = "core"
      }
      if (!ex.tipo) ex.tipo = "fuerza"
    }
  }
  return data
}

/* Normaliza un objeto proveniente de un respaldo o de localStorage antiguo */
export function normalizar(obj) {
  const base = { ...defaultData(), ...(obj || {}) }
  base.ejercicios = Array.isArray(base.ejercicios) ? base.ejercicios : []
  base.rutinas = Array.isArray(base.rutinas) ? base.rutinas : []
  base.entrenamientos = Array.isArray(base.entrenamientos) ? base.entrenamientos : []
  if (!Array.isArray(base.ejercicios) || base.ejercicios.length === 0) base.ejercicios = defaultEjercicios()
  return migrar(base, (obj && obj.schemaVersion) || 1)
}

/* Valida que un objeto tenga la forma de un respaldo de GymTrack */
export function esRespaldo(obj) {
  return obj && typeof obj === "object" &&
    Array.isArray(obj.ejercicios) &&
    Array.isArray(obj.entrenamientos) &&
    Array.isArray(obj.rutinas)
}