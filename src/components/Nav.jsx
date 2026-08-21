const VIEWS = [
  { id: "calendario", icono: "📅", texto: "Calendario" },
  { id: "entrenamiento", icono: "🏋️", texto: "Entrenar" },
  { id: "rutinas", icono: "📋", texto: "Rutinas" },
  { id: "historial", icono: "🗓️", texto: "Historial" },
  { id: "progreso", icono: "📈", texto: "Progreso" }
]

export default function Nav({ view, onChange }) {
  return (
    <nav className="app-nav" id="nav">
      {VIEWS.map(v => (
        <button
          key={v.id}
          className={"nav-btn" + (view === v.id ? " active" : "")}
          onClick={() => onChange(v.id)}
        >
          <span className="nav-icon">{v.icono}</span>
          <span className="nav-text">{v.texto}</span>
        </button>
      ))}
    </nav>
  )
}