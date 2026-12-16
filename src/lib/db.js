/* ============================================================
   GymTrack — Persistencia
   Layout (Firestore):
     users/{uid}/datos/config        -> { ejercicios, rutinas }
     users/{uid}/entrenamientos/{id} -> entrenamiento (con foto si hay)
     users/{uid}/informes/{YYYY-MM}  -> informe mensual (ver lib/informes.js)
   En MODO DEMO (sin claves de Firebase) se usa localStorage.
   ============================================================ */
import { db, isFirebaseConfigured } from '../firebase'
import {
  collection, doc, getDoc, getDocs, setDoc, deleteDoc, writeBatch
} from 'firebase/firestore'
import { defaultEjercicios } from './model'

const DEMO_KEY = "gymtrack_demo_v1"
const DEMO_INFORMES_KEY = "gymtrack_demo_informes_v1"

/* ---------- Backend local (modo demo) ---------- */
function readDemo() {
  try {
    const raw = localStorage.getItem(DEMO_KEY)
    return raw ? JSON.parse(raw) : null
  } catch { return null }
}

function writeDemo(data) {
  try { localStorage.setItem(DEMO_KEY, JSON.stringify(data)) } catch { /* cuota llena */ }
}

async function localLoadAll() {
  const d = readDemo()
  if (!d) return null
  return { ejercicios: d.ejercicios, rutinas: d.rutinas, entrenamientos: d.entrenamientos }
}

async function localSaveConfig({ ejercicios, rutinas }) {
  const d = readDemo() || { entrenamientos: [] }
  writeDemo({ ...d, ejercicios: ejercicios || [], rutinas: rutinas || [] })
}

async function localSaveEntrenamiento(ent) {
  const d = readDemo() || { ejercicios: [], rutinas: [], entrenamientos: [] }
  const entrenamientos = [...(d.entrenamientos || []).filter(e => e.id !== ent.id), ent]
  writeDemo({ ...d, entrenamientos })
}

async function localDeleteEntrenamiento(id) {
  const d = readDemo()
  if (!d) return
  writeDemo({ ...d, entrenamientos: (d.entrenamientos || []).filter(e => e.id !== id) })
}

async function localWriteBackup(data) {
  localStorage.removeItem(DEMO_INFORMES_KEY) // se regeneran con los datos nuevos
  writeDemo({
    ejercicios: data.ejercicios || [],
    rutinas: data.rutinas || [],
    entrenamientos: data.entrenamientos || []
  })
}

async function localClearAll() {
  localStorage.removeItem(DEMO_INFORMES_KEY)
  localStorage.removeItem(DEMO_KEY)
}

function localLoadInformes() {
  try { return JSON.parse(localStorage.getItem(DEMO_INFORMES_KEY) || "[]") } catch { return [] }
}

function localSaveInformes(informes) {
  const map = new Map(localLoadInformes().map(i => [i.mes, i]))
  for (const inf of informes) map.set(inf.mes, inf)
  try { localStorage.setItem(DEMO_INFORMES_KEY, JSON.stringify([...map.values()])) } catch { /* cuota */ }
}

/* ---------- Backend Firestore ---------- */
function informesCol(uid) {
  return collection(db, "users", uid, "informes")
}

/* Informes mensuales guardados, ordenados del más reciente al más antiguo */
export async function loadInformes(uid) {
  const lista = isFirebaseConfigured
    ? (await getDocs(informesCol(uid))).docs.map(d => d.data())
    : localLoadInformes()
  return lista.sort((a, b) => b.mes.localeCompare(a.mes))
}

/* Guarda (o sobrescribe) informes mensuales */
export async function saveInformes(uid, informes) {
  if (!informes.length) return
  if (!isFirebaseConfigured) return localSaveInformes(informes)
  const batch = writeBatch(db)
  for (const inf of informes) batch.set(doc(db, "users", uid, "informes", inf.mes), inf)
  await batch.commit()
}

function configDoc(uid) {
  return doc(db, "users", uid, "datos", "config")
}

function entrenamientosCol(uid) {
  return collection(db, "users", uid, "entrenamientos")
}

function entrenamientoDoc(uid, id) {
  return doc(db, "users", uid, "entrenamientos", id)
}

/* Carga todos los datos del usuario. Devuelve null si no tiene nada. */
export async function loadAll(uid) {
  if (!isFirebaseConfigured) return localLoadAll()

  const [configSnap, entsSnap] = await Promise.all([
    getDoc(configDoc(uid)),
    getDocs(entrenamientosCol(uid))
  ])
  const config = configSnap.exists() ? configSnap.data() : null
  const entrenamientos = entsSnap.docs
    .map(d => d.data())
    .sort((a, b) => a.fecha.localeCompare(b.fecha))

  if (!config && entrenamientos.length === 0) return null

  return {
    ejercicios: config?.ejercicios || defaultEjercicios(),
    rutinas: config?.rutinas || [],
    entrenamientos
  }
}

export async function saveConfig(uid, { ejercicios, rutinas }) {
  if (!isFirebaseConfigured) return localSaveConfig({ ejercicios, rutinas })
  await setDoc(configDoc(uid), {
    ejercicios: ejercicios || [],
    rutinas: rutinas || [],
    updatedAt: new Date().toISOString()
  })
}

export async function saveEntrenamiento(uid, ent) {
  if (!isFirebaseConfigured) return localSaveEntrenamiento(ent)
  await setDoc(entrenamientoDoc(uid, ent.id), ent)
}

/* Guarda varios entrenamientos a la vez (p. ej. tras fusionar ejercicios) */
export async function saveEntrenamientos(uid, ents) {
  if (!isFirebaseConfigured) {
    for (const ent of ents) await localSaveEntrenamiento(ent)
    return
  }
  const batch = writeBatch(db)
  for (const ent of ents) batch.set(entrenamientoDoc(uid, ent.id), ent)
  await batch.commit()
}

export async function deleteEntrenamiento(uid, id) {
  if (!isFirebaseConfigured) return localDeleteEntrenamiento(id)
  await deleteDoc(entrenamientoDoc(uid, id))
}

/* Elimina varios entrenamientos a la vez usando batch */
export async function deleteEntrenamientosBatch(uid, ids) {
  if (!isFirebaseConfigured) {
    for (const id of ids) await localDeleteEntrenamiento(id)
    return
  }
  const BATCH_LIMIT = 450
  for (let i = 0; i < ids.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db)
    for (const id of ids.slice(i, i + BATCH_LIMIT)) {
      batch.delete(entrenamientoDoc(uid, id))
    }
    await batch.commit()
  }
}

/* Sustituye todos los datos del usuario por un respaldo (importación).
   Borra también los informes mensuales: se calcularon con los datos anteriores. */
export async function writeBackup(uid, data) {
  if (!isFirebaseConfigured) return localWriteBackup(data)

  const BATCH_LIMIT = 450

  const configBatch = writeBatch(db)
  configBatch.set(configDoc(uid), {
    ejercicios: data.ejercicios || [],
    rutinas: data.rutinas || [],
    updatedAt: new Date().toISOString()
  })
  await configBatch.commit()

  const existing = await getDocs(entrenamientosCol(uid))
  const deletes = existing.docs.map(d => d.delete ? d.delete() : deleteDoc(d.ref))
  const deleteChunks = []
  for (let i = 0; i < deletes.length; i += BATCH_LIMIT) {
    deleteChunks.push(Promise.all(deletes.slice(i, i + BATCH_LIMIT)))
  }
  await Promise.all(deleteChunks)

  const informes = await getDocs(informesCol(uid))
  for (let i = 0; i < informes.docs.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db)
    for (const snap of informes.docs.slice(i, i + BATCH_LIMIT)) batch.delete(snap.ref)
    await batch.commit()
  }

  const ents = data.entrenamientos || []
  for (let i = 0; i < ents.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db)
    for (const ent of ents.slice(i, i + BATCH_LIMIT)) {
      batch.set(entrenamientoDoc(uid, ent.id), ent)
    }
    await batch.commit()
  }
}

/* Borra todos los datos del usuario (empezar de cero) */
export async function clearAll(uid) {
  if (!isFirebaseConfigured) return localClearAll()

  const batch = writeBatch(db)
  batch.delete(configDoc(uid))
  const existing = await getDocs(entrenamientosCol(uid))
  for (const snap of existing.docs) batch.delete(snap.ref)
  const informes = await getDocs(informesCol(uid))
  for (const snap of informes.docs) batch.delete(snap.ref)
  await batch.commit()
}