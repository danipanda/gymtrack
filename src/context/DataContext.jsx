import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from './AuthContext'
import { useToast } from './ToastContext'
import { esCardio, num } from '../lib/util'
import { defaultData, esRespaldo, normalizar, uid } from '../lib/model'
import { computeRecords } from '../lib/store'
import { norm } from '../lib/hevy'
import { generarInforme, informesPendientes } from '../lib/informes'
import {
  loadAll, loadInformes, saveInformes, saveConfig, saveEntrenamiento, saveEntrenamientos, deleteEntrenamiento, deleteEntrenamientosBatch, writeBackup, clearAll
} from '../lib/db'

const DataContext = createContext(null)

const LEGACY_KEY = "gymtrack_data_v1"

function cacheKey(uid) { return `gymtrack_cache_v1_${uid}` }

function readCache(uid) {
  try {
    const raw = localStorage.getItem(cacheKey(uid))
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (parsed && Array.isArray(parsed.ejercicios)) return parsed
    return null
  } catch { return null }
}

function writeCache(uid, data) {
  try {
    localStorage.setItem(cacheKey(uid), JSON.stringify({
      ejercicios: data.ejercicios, rutinas: data.rutinas, entrenamientos: data.entrenamientos
    }))
  } catch { /* cuota llena: ignorar */ }
}

function readLegacy() {
  try {
    const raw = localStorage.getItem(LEGACY_KEY)
    if (!raw) return null
    const obj = JSON.parse(raw)
    if (esRespaldo(obj)) return normalizar(obj)
    return null
  } catch { return null }
}

export function DataProvider({ children }) {
  const { user } = useAuth()
  const toast = useToast()
  const [data, setData] = useState(null)      // { ejercicios, rutinas, entrenamientos }
  const [status, setStatus] = useState("idle") // idle | loading | ready | error
  const [offerImport, setOfferImport] = useState(false)
  const dataRef = useRef(data)

  useEffect(() => { dataRef.current = data }, [data])

  /* ---------- Informes mensuales ---------- */
  const [informes, setInformes] = useState([])
  const informesUidRef = useRef(null)
  useEffect(() => {
    if (!user) { setInformes([]); informesUidRef.current = null; return }
    if (status !== "ready" || !dataRef.current) return
    if (informesUidRef.current === user.uid) return
    informesUidRef.current = user.uid
    let cancel = false
    ;(async () => {
      try {
        const existentes = await loadInformes(user.uid)
        // Cada mes cerrado sin informe (últimos 12) se genera y guarda una vez
        const nuevos = informesPendientes(dataRef.current.entrenamientos, existentes)
        if (nuevos.length) await saveInformes(user.uid, nuevos)
        if (cancel) return
        setInformes([...existentes, ...nuevos].sort((a, b) => b.mes.localeCompare(a.mes)))
      } catch {
        informesUidRef.current = null // reintentar en la próxima carga
      }
    })()
    return () => { cancel = true }
  }, [user, status])

  // Si llegan entrenamientos de meses sin informe (p. ej. importación Hevy), generarlos
  const informesCargados = informesUidRef.current === user?.uid
  const nEnts = data?.entrenamientos?.length ?? 0
  useEffect(() => {
    if (!user || !informesCargados || !dataRef.current) return
    const nuevos = informesPendientes(dataRef.current.entrenamientos, informes)
    if (!nuevos.length) return
    setInformes(prev => [...prev, ...nuevos].sort((a, b) => b.mes.localeCompare(a.mes)))
    saveInformes(user.uid, nuevos).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nEnts])

  /* ---------- Carga al iniciar sesión ---------- */
  useEffect(() => {
    if (!user) {
      setData(null)
      setStatus("idle")
      setOfferImport(false)
      return
    }
    let cancel = false
    setStatus("loading")
    setOfferImport(false)

    ;(async () => {
      try {
        const loaded = await loadAll(user.uid)
        if (cancel) return
        if (loaded) {
          const rutinasSinId = loaded.rutinas.some(r => !r.id)
          if (rutinasSinId) {
            loaded.rutinas = loaded.rutinas.map(r => r.id ? r : { ...r, id: uid() })
            commit(loaded)
            syncConfig(loaded)
          } else {
            commit(loaded)
          }
          setStatus("ready")
          return
        }
        const cached = readCache(user.uid)
        if (cached) {
          commit(cached)
          setStatus("ready")
          return
        }
        const legacy = readLegacy()
        if (legacy) {
          setData(null)
          setOfferImport(true)
          setStatus("ready")
          return
        }
        commit(defaultData())
        setStatus("ready")
      } catch (e) {
        if (cancel) return
        const cached = readCache(user.uid)
        if (cached) {
          commit(cached)
          setStatus("ready")
          toast("Sin conexión: mostrando datos locales.", false)
        } else {
          setStatus("error")
        }
      }
    })()

    return () => { cancel = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user])

  /* ---------- Helpers ---------- */
  const syncTimerRef = useRef(null)
  const pendingSyncRef = useRef(null)

  function commit(next) {
    setData(next)
    if (user) writeCache(user.uid, next)
  }

  function scheduleSyncConfig(next) {
    if (!user) return
    pendingSyncRef.current = next
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current)
    syncTimerRef.current = setTimeout(async () => {
      const data = pendingSyncRef.current
      if (!data) return
      try {
        await saveConfig(user.uid, { ejercicios: data.ejercicios, rutinas: data.rutinas })
      } catch {
        toast("No se pudo sincronizar con la nube.")
      }
    }, 500)
  }

  async function syncConfig(next) {
    if (!user) return
    try {
      await saveConfig(user.uid, { ejercicios: next.ejercicios, rutinas: next.rutinas })
    } catch {
      toast("No se pudo sincronizar con la nube.")
    }
  }

  async function syncEntrenamiento(next, ent) {
    if (!user) return
    try {
      await saveEntrenamiento(user.uid, ent)
    } catch {
      toast("No se pudo sincronizar con la nube.")
    }
  }

  /* ---------- Acciones ---------- */
  const actions = {
    async addEjercicio(nombre, grupo, tipo, tiempoDefecto) {
      const ej = { id: uid(), nombre: nombre.trim(), grupo: grupo || "", tipo: tipo || "fuerza" }
      if (esCardio(ej.tipo) && tiempoDefecto) ej.tiempoDefecto = num(tiempoDefecto)
      const next = { ...dataRef.current, ejercicios: [...dataRef.current.ejercicios, ej] }
      commit(next)
      scheduleSyncConfig(next)
      return ej
    },

    async deleteEjercicio(id) {
      const next = { ...dataRef.current, ejercicios: dataRef.current.ejercicios.filter(e => e.id !== id) }
      commit(next)
      scheduleSyncConfig(next)
    },

    /* Actualiza campos de un ejercicio del catálogo */
    async updateEjercicio(id, campos) {
      const next = {
        ...dataRef.current,
        ejercicios: dataRef.current.ejercicios.map(e => e.id === id ? { ...e, ...campos } : e)
      }
      commit(next)
      scheduleSyncConfig(next)
    },

    /* Fusiona varios ejercicios en uno: reescribe sus referencias en
       entrenamientos y rutinas, y los elimina del catálogo. */
    async mergeEjercicios(keepId, removeIds) {
      const set = new Set(removeIds)
      const keeper = dataRef.current.ejercicios.find(e => e.id === keepId)
      if (!keeper) return

      const entrenamientos = dataRef.current.entrenamientos.map(ent => {
        const ejercicios = ent.ejercicios.map(ex => {
          if (!set.has(ex.ejercicioId)) return ex
          return { ...ex, ejercicioId: keepId, nombre: keeper.nombre, grupo: keeper.grupo || "", tipo: keeper.tipo || "fuerza" }
        })
        const estrellas = (ent.estrellas || []).map(s =>
          set.has(s.ejercicioId) ? { ...s, ejercicioId: keepId, nombre: keeper.nombre } : s
        )
        return { ...ent, ejercicios, estrellas }
      })
      const rutinas = dataRef.current.rutinas.map(r => ({
        ...r,
        items: r.items.map(it => set.has(it.ejercicioId) ? { ...it, ejercicioId: keepId } : it)
      }))
      const ejercicios = dataRef.current.ejercicios.filter(e => !set.has(e.id))
      const next = { ...dataRef.current, ejercicios, rutinas, entrenamientos }
      commit(next)
      await syncConfig(next)
      if (!user) return
      try {
        await saveEntrenamientos(user.uid, entrenamientos)
      } catch {
        toast("No se pudo sincronizar con la nube.")
      }
    },

    async saveRutina(rutina) {
      const id = rutina.id || uid()
      const saved = { ...rutina, id }
      const rutinas = [...dataRef.current.rutinas.filter(r => r.id !== id), saved]
      const next = { ...dataRef.current, rutinas }
      commit(next)
      scheduleSyncConfig(next)
    },

    async deleteRutina(id) {
      const next = { ...dataRef.current, rutinas: dataRef.current.rutinas.filter(r => r.id !== id) }
      commit(next)
      scheduleSyncConfig(next)
    },

    async saveEntrenamiento(ent) {
      const entrenamientos = [...dataRef.current.entrenamientos.filter(e => e.id !== ent.id), ent]
      const next = { ...dataRef.current, entrenamientos }
      commit(next)
      await syncEntrenamiento(next, ent)
    },

    async deleteEntrenamiento(id) {
      const next = { ...dataRef.current, entrenamientos: dataRef.current.entrenamientos.filter(e => e.id !== id) }
      commit(next)
      if (!user) return
      try {
        await deleteEntrenamiento(user.uid, id)
      } catch {
        toast("No se pudo sincronizar con la nube.")
      }
    },

    async deleteEntrenamientos(ids) {
      const set = new Set(ids)
      const next = { ...dataRef.current, entrenamientos: dataRef.current.entrenamientos.filter(e => !set.has(e.id)) }
      commit(next)
      if (!user) return
      try {
        await deleteEntrenamientosBatch(user.uid, ids)
      } catch {
        toast("No se pudo sincronizar la eliminación con la nube.")
      }
    },

    /* Importa un respaldo (JSON o datos antiguos de localStorage) sustituyendo todo */
    async importBackup(obj) {
      if (!esRespaldo(obj)) return false
      try {
        const norm = normalizar(obj)
        await writeBackup(user.uid, norm)
        // Los informes se borraron con el respaldo: se regeneran con los datos importados
        const nuevos = informesPendientes(norm.entrenamientos, [])
        setInformes(nuevos.sort((a, b) => b.mes.localeCompare(a.mes)))
        if (nuevos.length) saveInformes(user.uid, nuevos).catch(() => {})
        commit(norm)
        setOfferImport(false)
        return true
      } catch {
        toast("No se pudo importar el respaldo.")
        return false
      }
    },

    /* Importa entrenamientos de Hevy: crea los ejercicios nuevos,
       evita duplicar sesiones ya existentes (misma fecha + nombre + origen hevy)
       y guarda todo. Recibe el resultado de parseHevy(). */
    async importarHevy({ entrenamientos, ejerciciosNuevos }) {
      if (!Array.isArray(entrenamientos) || !entrenamientos.length) return false
      const actual = dataRef.current

      // Nombre canónico -> ejercicio nuevo (dedupe por nombre normalizado)
      const nombres = new Set(actual.ejercicios.map(e => norm(e.nombre)))
      const nuevos = new Map() // clave normalizada -> id real
      const ejercicios = [...actual.ejercicios]
      for (const n of ejerciciosNuevos) {
        if (nombres.has(norm(n.nombre))) continue
        const ej = { id: uid(), nombre: n.nombre.trim(), grupo: n.grupo || "", tipo: n.tipo || "fuerza" }
        ejercicios.push(ej)
        nuevos.set(n.clave, ej.id)
        nombres.add(norm(n.nombre))
      }

      // Reasignar ids provisionales "nuevo:clave" a los ids reales
      const yaExistentes = new Set(
        actual.entrenamientos
          .filter(e => e.origen === "hevy")
          .map(e => `${e.fecha}|${e.nombre}`)
      )
      const entrenamientosFinales = []
      for (const ent of entrenamientos) {
        if (yaExistentes.has(`${ent.fecha}|${ent.nombre}`)) continue
        yaExistentes.add(`${ent.fecha}|${ent.nombre}`)
        const ejerciciosF = ent.ejercicios.map(ex => {
          if (ex.ejercicioId.startsWith("nuevo:")) {
            const id = nuevos.get(ex.ejercicioId.slice(6))
            if (id) return { ...ex, ejercicioId: id }
          }
          return ex
        })
        entrenamientosFinales.push({ ...ent, ejercicios: ejerciciosF })
      }

      const next = { ...actual, ejercicios, entrenamientos: [...actual.entrenamientos, ...entrenamientosFinales] }
      commit(next)
      await syncConfig(next)
      if (user) {
        try {
          await saveEntrenamientos(user.uid, entrenamientosFinales)
        } catch {
          toast("No se pudo sincronizar con la nube.")
        }
      }
      return true
    },

    /* Vuelve a generar el informe de un mes con los datos actuales */
    async regenerarInforme(mes) {
      const inf = generarInforme(dataRef.current.entrenamientos, mes)
      if (!inf) { toast("Ese mes ya no tiene entrenamientos."); return false }
      try {
        await saveInformes(user.uid, [inf])
      } catch {
        toast("No se pudo guardar el informe en la nube.")
        return false
      }
      setInformes(prev => [...prev.filter(i => i.mes !== mes), inf].sort((a, b) => b.mes.localeCompare(a.mes)))
      return true
    },

    /* Empieza de cero (borra todo lo que haya en la nube para este usuario) */
    async startFresh() {
      try {
        await clearAll(user.uid)
      } catch { /* sin red: se borra igualmente en local */ }
      commit(defaultData())
      setInformes([])
      setOfferImport(false)
      localStorage.removeItem(LEGACY_KEY)
    }
  }

  const entKey = data?.entrenamientos?.length ?? 0
  const records = useMemo(
    () => (data ? computeRecords(data.entrenamientos) : {}),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [entKey]
  )

  const value = { data, status, offerImport, records, informes, ...actions }
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData() {
  return useContext(DataContext)
}