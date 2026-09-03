import { useMemo, useState } from 'react'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import { escapeHtml, formatFecha, num, PARTES, parteById, esCardio } from '../lib/util'
import { usoEjercicio } from '../lib/store'
import { uid } from '../lib/model'
import { useReorder } from '../lib/useReorder'
import Modal from '../components/Modal'
import EjercicioOptions from '../components/EjercicioOptions'

export default function Rutinas() {
  const { data, saveRutina, deleteRutina, addEjercicio, deleteEjercicio, updateEjercicio, mergeEjercicios } = useData()
  const toast = useToast()
  const [editor, setEditor] = useState(null)
  const [showCatalog, setShowCatalog] = useState(false)

  function eliminar(r) {
    if (confirm(`¿Eliminar la rutina "${r.nombre}"?`)) {
      deleteRutina(r.id)
      toast("Rutina eliminada.")
    }
  }

  return (
    <>
      <h2 className="page-title">Rutinas de entrenamiento</h2>
      <p className="page-subtitle">Crea planes de ejercicios reutilizables para tus sesiones.</p>
      <div className="flex-between" style={{ marginBottom: 16 }}>
        <button className="btn btn-primary" onClick={() => setEditor({ id: null, nombre: "", items: [] })}>+ Nueva rutina</button>
        <button className="btn btn-ghost btn-sm" onClick={() => setShowCatalog(true)}>Gestionar catálogo</button>
      </div>

      {data.rutinas.length ? (
        data.rutinas.map(r => {
          const ejercicios = r.items.map(i => {
            const ej = data.ejercicios.find(e => e.id === i.ejercicioId)
            return ej ? `${escapeHtml(ej.nombre)} (${i.series}×${i.reps})` : "¿?"
          }).join(", ")
          return (
            <div key={r.id} className="routine-item">
              <div>
                <div style={{ fontWeight: 700, marginBottom: 2 }}>{escapeHtml(r.nombre)}</div>
                <div className="meta">{r.items.length} ejercicios • {ejercicios}</div>
              </div>
              <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
                <button className="btn btn-ghost btn-sm" onClick={() => setEditor({ id: r.id, nombre: r.nombre, items: r.items.map(i => ({ ...i })) })}>Editar</button>
                <button className="btn btn-danger btn-sm" onClick={() => eliminar(r)}>Eliminar</button>
              </div>
            </div>
          )
        })
      ) : (
        <div className="empty"><span className="big">📋</span>No tienes rutinas todavía. Crea una para empezar.</div>
      )}

      {editor && (
        <RutinaEditor
          rutina={editor}
          onClose={() => setEditor(null)}
          onSave={async (r) => {
            await saveRutina(r)
            setEditor(null)
            toast("Rutina guardada ✓")
          }}
        />
      )}

      {showCatalog && (
        <Catalogo
          onClose={() => setShowCatalog(false)}
          addEjercicio={addEjercicio}
          deleteEjercicio={deleteEjercicio}
          updateEjercicio={updateEjercicio}
          mergeEjercicios={mergeEjercicios}
        />
      )}
    </>
  )
}

function RutinaItem({ it, i, setItems, ejercicios, compact, onMoveUp, onMoveDown, total }) {
  const ej = ejercicios.find(e => e.id === it.ejercicioId)
  const onReorder = (from, to) => {
    setItems(prev => {
      const copy = [...prev]
      const [moved] = copy.splice(from, 1)
      copy.splice(to, 0, moved)
      return copy
    })
  }
  const { onPointerDown } = useReorder(i, onReorder)

  if (compact) {
    return (
      <div className="reorder-item reorder-compact" style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4, padding: "6px 8px", background: "var(--bg-soft)", borderRadius: 8, border: "1px solid var(--border)", cursor: "grab" }}>
        <span className="reorder-arrows">
          <button type="button" className="reorder-arrow" disabled={i === 0} onClick={() => onMoveUp(i)} aria-label="Mover arriba">▲</button>
          <button type="button" className="reorder-arrow" disabled={i === total - 1} onClick={() => onMoveDown(i)} aria-label="Mover abajo">▼</button>
        </span>
        <span className="reorder-idx">{i + 1}</span>
        <span className="drag-handle" role="button" aria-label="Arrastrar para reordenar" onPointerDown={onPointerDown}>⋮⋮</span>
        <span style={{ flex: 1, fontWeight: 600, fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{escapeHtml(ej?.nombre || "¿?")}</span>
      </div>
    )
  }

  return (
    <div className="reorder-item" style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8, padding: 8, background: "var(--bg-soft)", borderRadius: 8, border: "1px solid var(--border)" }}>
      <span className="drag-handle" role="button" aria-label="Arrastrar para reordenar" onPointerDown={onPointerDown}>⋮⋮</span>
      <span style={{ flex: 1, fontWeight: 600 }}>{escapeHtml(ej?.nombre || "¿?")}</span>
      <input type="number" value={it.series} min="1" style={{ width: 70 }} onChange={(e) => {
        setItems(prev => { const copy = [...prev]; copy[i] = { ...copy[i], series: e.target.value }; return copy })
      }} />
      <span className="muted">×</span>
      <input type="number" value={it.reps} min="1" style={{ width: 70 }} onChange={(e) => {
        setItems(prev => { const copy = [...prev]; copy[i] = { ...copy[i], reps: e.target.value }; return copy })
      }} />
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setItems(prev => prev.filter((_, j) => j !== i))}>✕</button>
    </div>
  )
}

function RutinaEditor({ rutina, onClose, onSave }) {
  const { data } = useData()
  const toast = useToast()
  const [nombre, setNombre] = useState(rutina.nombre)
  const [items, setItems] = useState(() => rutina.items.map(it => ({ ...it, _key: it._key || uid() })))
  const [nuevoEj, setNuevoEj] = useState("")
  const [nuevoSeries, setNuevoSeries] = useState(3)
  const [nuevoReps, setNuevoReps] = useState(10)
  const [reorderMode, setReorderMode] = useState(false)

  function anadir() {
    if (!nuevoEj) { toast("Selecciona un ejercicio."); return }
    setItems(prev => [...prev, { ejercicioId: nuevoEj, series: num(nuevoSeries) || 3, reps: num(nuevoReps) || 10, _key: uid() }])
    setNuevoEj("")
  }

  function moveUp(idx) {
    if (idx <= 0) return
    setItems(prev => { const c = [...prev]; [c[idx - 1], c[idx]] = [c[idx], c[idx - 1]]; return c })
  }
  function moveDown(idx) {
    setItems(prev => { if (idx >= prev.length - 1) return prev; const c = [...prev]; [c[idx], c[idx + 1]] = [c[idx + 1], c[idx]]; return c })
  }

  function guardar() {
    if (!nombre.trim()) { toast("Escribe un nombre para la rutina."); return }
    if (!items.length) { toast("Añade al menos un ejercicio."); return }
    onSave({
      id: rutina.id,
      nombre: nombre.trim(),
      items: items.map(({ _key, ...it }) => ({ ejercicioId: it.ejercicioId, series: num(it.series) || 1, reps: num(it.reps) || 1 }))
    })
  }

  return (
    <Modal open onClose={onClose}>
      <h3>{rutina.id ? "Editar rutina" : "Nueva rutina"}</h3>
      <div className="form-row">
        <div className="field wide">
          <label>Nombre de la rutina</label>
          <input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej: Push / Pull / Legs" />
        </div>
      </div>

      {items.length >= 2 && (
        <div className="flex-between" style={{ marginBottom: 8 }}>
          <span className="muted" style={{ fontSize: 12 }}>{items.length} ejercicios</span>
          <button className={"btn btn-sm " + (reorderMode ? "btn-primary" : "btn-ghost")} onClick={() => setReorderMode(!reorderMode)}>
            {reorderMode ? "✓ Listo" : "🔀 Reordenar"}
          </button>
        </div>
      )}

      <div id="rut-items" className={"reorder-list" + (reorderMode ? " reorder-active" : "")}>
        {items.map((it, i) => (
          <RutinaItem
            key={it._key}
            it={it} i={i}
            setItems={setItems}
            ejercicios={data.ejercicios}
            compact={reorderMode}
            onMoveUp={moveUp}
            onMoveDown={moveDown}
            total={items.length}
          />
        ))}
      </div>

      <div className="form-row" style={{ marginTop: 10 }}>
        <div className="field">
          <label>Ejercicio</label>
          <EjercicioOptions ejercicios={data.ejercicios} entrenamientos={data.entrenamientos} value={nuevoEj} onChange={setNuevoEj} emptyLabel="— Selecciona —" />
        </div>
        <div className="field" style={{ flex: "0 0 90px" }}><label>Series</label><input type="number" value={nuevoSeries} min="1" onChange={(e) => setNuevoSeries(e.target.value)} /></div>
        <div className="field" style={{ flex: "0 0 90px" }}><label>Reps</label><input type="number" value={nuevoReps} min="1" onChange={(e) => setNuevoReps(e.target.value)} /></div>
        <div className="field" style={{ flex: "0 0 auto" }}><label>&nbsp;</label><button className="btn btn-primary" onClick={anadir}>+ Añadir</button></div>
      </div>

      <div className="modal-actions">
        <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" onClick={guardar}>Guardar</button>
      </div>
    </Modal>
  )
}

function Catalogo({ onClose, addEjercicio, deleteEjercicio, updateEjercicio, mergeEjercicios }) {
  const { data } = useData()
  const toast = useToast()
  const [nombre, setNombre] = useState("")
  const [grupo, setGrupo] = useState(PARTES[0].id)
  const [tipo, setTipo] = useState("fuerza")
  const [tiempo, setTiempo] = useState("")
  const [busqueda, setBusqueda] = useState("")
  const [filtroGrupo, setFiltroGrupo] = useState("todos")
  const [editando, setEditando] = useState(null)
  const [fusionando, setFusionando] = useState(null)

  const usoPorEj = useMemo(() => {
    const map = new Map()
    for (const ej of data.ejercicios) {
      map.set(ej.id, usoEjercicio(data.entrenamientos, ej.id))
    }
    return map
  }, [data.ejercicios, data.entrenamientos])

  const grupos = useMemo(() => {
    const set = new Set([...PARTES.map(p => p.id), ...data.ejercicios.map(e => e.grupo).filter(Boolean)])
    return [...set]
  }, [data.ejercicios])

  const lista = data.ejercicios
    .filter(e => filtroGrupo === "todos" || e.grupo === filtroGrupo)
    .filter(e => !busqueda || e.nombre.toLowerCase().includes(busqueda.toLowerCase()))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))

  async function anadir() {
    if (!nombre.trim()) { toast("Escribe el nombre del ejercicio."); return }
    if (data.ejercicios.some(e => e.nombre.toLowerCase() === nombre.trim().toLowerCase())) {
      toast("Ese ejercicio ya existe en el catálogo.")
      return
    }
    await addEjercicio(nombre, grupo, tipo, num(tiempo) || null)
    setNombre("")
    toast("Ejercicio añadido ✓")
  }

  function eliminar(ej) {
    const enUso = data.entrenamientos.some(ent => ent.ejercicios.some(x => x.ejercicioId === ej.id)) ||
                  data.rutinas.some(r => r.items.some(i => i.ejercicioId === ej.id))
    if (confirm(`¿Eliminar "${ej.nombre}" del catálogo?${enUso ? " Está en uso en entrenamientos/rutinas; esos registros se mantendrán pero sin nombre en el catálogo." : ""}`)) {
      deleteEjercicio(ej.id)
    }
  }

  return (
    <>
      <Modal open onClose={onClose}>
        <h3>Catálogo de ejercicios</h3>
        <p className="modal-sub">Añade, edita, fusiona y elimina ejercicios. El cambio solo afecta al catálogo; el historial guarda sus propios datos.</p>

        <div className="form-row">
          <div className="field"><label>Nombre</label><input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej: Press inclinado" /></div>
          <div className="field">
            <label>Parte corporal</label>
            <select value={grupo} onChange={(e) => setGrupo(e.target.value)}>
              {PARTES.map(p => <option key={p.id} value={p.id}>{p.icono} {p.nombre}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Tipo</label>
            <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
              <option value="fuerza">Fuerza (kg)</option>
              <option value="cardio">Cardio (tiempo)</option>
            </select>
          </div>
          {tipo === "cardio" && (
            <div className="field" style={{ flex: "0 0 120px" }}>
              <label>Duración (min)</label>
              <input type="number" value={tiempo} placeholder="75" min="1" onChange={(e) => setTiempo(e.target.value)} />
            </div>
          )}
          <div className="field" style={{ flex: "0 0 auto" }}><label>&nbsp;</label><button className="btn btn-primary" onClick={anadir}>+ Añadir</button></div>
        </div>

        <div className="form-row" style={{ alignItems: "center", marginTop: 4 }}>
          <div className="field" style={{ flex: "1 1 220px" }}>
            <input type="text" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="🔍 Buscar ejercicio…" />
          </div>
          <div className="catalog-chips">
            <button className={"chip" + (filtroGrupo === "todos" ? " active" : "")} onClick={() => setFiltroGrupo("todos")}>Todos</button>
            {grupos.filter(g => g !== "todos").map(g => (
              <button key={g} className={"chip" + (filtroGrupo === g ? " active" : "")} onClick={() => setFiltroGrupo(filtroGrupo === g ? "todos" : g)}>
                {parteById(g).icono} {parteById(g).nombre}
              </button>
            ))}
          </div>
        </div>

        <div style={{ maxHeight: 340, overflowY: "auto" }}>
          {lista.length === 0 && <div className="empty">Sin resultados.</div>}
          {lista.map(e => {
            const uso = usoPorEj.get(e.id) || { sesiones: 0, ultima: null }
            return (
              <div key={e.id} className="record-row">
                <span className="record-name">
                  {escapeHtml(e.nombre)}
                  {e.grupo ? <span className="badge badge-dim">{escapeHtml(parteById(e.grupo).nombre)}</span> : ""}
                  {esCardio(e.tipo) ? <span className="badge badge-dim">⏱</span> : ""}
                </span>
                <span className="catalog-uso">
                  {uso.sesiones ? `🧾 ${uso.sesiones} sesión(es) · ${formatFecha(uso.ultima)}` : "Sin uso"}
                </span>
                <span className="catalog-acciones">
                  <button className="btn btn-ghost btn-sm" onClick={() => setEditando(e)}>Editar</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => setFusionando(e)}>Fusionar</button>
                  <button className="btn btn-danger btn-sm" onClick={() => eliminar(e)}>✕</button>
                </span>
              </div>
            )
          })}
        </div>

        <div className="modal-actions"><button className="btn btn-ghost" onClick={onClose}>Cerrar</button></div>
      </Modal>

      {editando && (
        <EditarEjercicio
          ejercicio={editando}
          onClose={() => setEditando(null)}
          onSave={async (campos) => {
            await updateEjercicio(editando.id, campos)
            setEditando(null)
            toast("Ejercicio actualizado ✓")
          }}
        />
      )}

      {fusionando && (
        <FusionarEjercicio
          ejercicio={fusionando}
          onClose={() => setFusionando(null)}
          onFusionar={async (keepId) => {
            await mergeEjercicios(keepId, [fusionando.id])
            setFusionando(null)
            toast("Ejercicio fusionado ✓")
          }}
        />
      )}
    </>
  )
}

function EditarEjercicio({ ejercicio, onClose, onSave }) {
  const { data } = useData()
  const toast = useToast()
  const [nombre, setNombre] = useState(ejercicio.nombre)
  const [grupo, setGrupo] = useState(ejercicio.grupo || PARTES[0].id)
  const [tipo, setTipo] = useState(ejercicio.tipo || "fuerza")
  const [tiempo, setTiempo] = useState(ejercicio.tiempoDefecto || "")

  function guardar() {
    if (!nombre.trim()) { toast("Escribe el nombre del ejercicio."); return }
    if (data.ejercicios.some(e => e.id !== ejercicio.id && e.nombre.toLowerCase() === nombre.trim().toLowerCase())) {
      toast("Ese ejercicio ya existe en el catálogo.")
      return
    }
    onSave({ nombre: nombre.trim(), grupo, tipo, ...(tipo === "cardio" && num(tiempo) ? { tiempoDefecto: num(tiempo) } : {}) })
  }

  return (
    <Modal open onClose={onClose}>
      <h3>✏️ Editar ejercicio</h3>
      <div className="form-row">
        <div className="field wide">
          <label>Nombre</label>
          <input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} />
        </div>
      </div>
      <div className="form-row">
        <div className="field">
          <label>Parte corporal</label>
          <select value={grupo} onChange={(e) => setGrupo(e.target.value)}>
            {PARTES.map(p => <option key={p.id} value={p.id}>{p.icono} {p.nombre}</option>)}
          </select>
        </div>
        <div className="field">
          <label>Tipo</label>
          <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="fuerza">Fuerza (kg)</option>
            <option value="cardio">Cardio (tiempo)</option>
          </select>
        </div>
        {tipo === "cardio" && (
          <div className="field" style={{ flex: "0 0 120px" }}>
            <label>Duración (min)</label>
            <input type="number" value={tiempo} min="1" onChange={(e) => setTiempo(e.target.value)} />
          </div>
        )}
      </div>
      <div className="modal-actions">
        <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" onClick={guardar}>Guardar</button>
      </div>
    </Modal>
  )
}

function FusionarEjercicio({ ejercicio, onClose, onFusionar }) {
  const { data } = useData()
  const [busqueda, setBusqueda] = useState("")
  const [keepId, setKeepId] = useState("")

  const candidatos = data.ejercicios
    .filter(e => e.id !== ejercicio.id)
    .filter(e => !busqueda || e.nombre.toLowerCase().includes(busqueda.toLowerCase()))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))

  const keeper = keepId && data.ejercicios.find(e => e.id === keepId)

  return (
    <Modal open onClose={onClose}>
      <h3>🔀 Fusionar ejercicio</h3>
      <p className="modal-sub">
        <b>“{escapeHtml(ejercicio.nombre)}”</b> se fusionará en otro ejercicio: todo su historial
        (series, récords y apariciones en rutinas) pasará al ejercicio elegido, y
        <b> “{escapeHtml(ejercicio.nombre)}”</b> se eliminará del catálogo.
      </p>
      <div className="field" style={{ marginBottom: 10 }}>
        <input type="text" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="🔍 Buscar destino…" />
      </div>
      <div style={{ maxHeight: 220, overflowY: "auto" }}>
        {candidatos.length === 0 && <div className="empty">Sin resultados.</div>}
        {candidatos.map(e => (
          <div
            key={e.id}
            className={"record-row" + (keepId === e.id ? " selected" : "")}
            onClick={() => setKeepId(e.id)}
            style={{ cursor: "pointer" }}
          >
            <span className="record-name">
              {escapeHtml(e.nombre)}
              {e.grupo ? <span className="badge badge-dim">{escapeHtml(parteById(e.grupo).nombre)}</span> : ""}
            </span>
            <span className="muted">{keepId === e.id ? "✓" : ""}</span>
          </div>
        ))}
      </div>
      <div className="modal-actions">
        <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" disabled={!keeper} onClick={() => onFusionar(keepId)}>
          {keeper ? `Fusionar en “${escapeHtml(keeper.nombre)}”` : "Selecciona un destino"}
        </button>
      </div>
    </Modal>
  )
}