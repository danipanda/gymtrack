import { useState, useMemo } from 'react'
import { ToastProvider } from './context/ToastContext'
import { AuthProvider, useAuth } from './context/AuthContext'
import { DataProvider, useData } from './context/DataContext'
import Nav from './components/Nav'
import Login from './views/Login'
import Import from './views/Import'
import Calendario from './views/Calendario'
import Entrenamiento from './views/Entrenamiento'
import Rutinas from './views/Rutinas'
import Historial from './views/Historial'
import Progreso from './views/Progreso'

function Loading() {
  return (
    <div className="loading-wrap">
      <div className="spinner" />
      <p>Cargando GymTrack…</p>
    </div>
  )
}

function ErrorScreen({ onRetry }) {
  return (
    <div className="loading-wrap">
      <p style={{ marginBottom: 12 }}>No se pudo cargar tus datos.</p>
      <button className="btn btn-primary" onClick={onRetry}>Reintentar</button>
    </div>
  )
}

function Main({ view, setView, onRetry }) {
  const { user, logout, isDemo } = useAuth()
  const { status, offerImport } = useData()

  if (status === "error") return <ErrorScreen onRetry={onRetry} />
  if (status !== "ready") return <Loading />
  if (offerImport) return <Import />

  const views = useMemo(() => [
    { id: "calendario", el: <Calendario /> },
    { id: "entrenamiento", el: <Entrenamiento /> },
    { id: "rutinas", el: <Rutinas /> },
    { id: "historial", el: <Historial /> },
    { id: "progreso", el: <Progreso /> }
  ], [])

  return (
    <>
      {isDemo && (
        <div className="demo-banner">
          ⚡ Modo demo: tus datos se guardan solo en este navegador. Para sincronizarlos
          en la nube, configura tu proyecto de Firebase (ver <code>README.md</code>).
        </div>
      )}
      <header className="app-header">
        <div className="app-header__brand">
          <span className="app-header__logo">🏋️</span>
          <h1>GymTrack</h1>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {user?.photoURL && (
            <img
              className="avatar"
              src={user.photoURL}
              alt={user.displayName || "usuario"}
              title={user.displayName || user.email || ""}
            />
          )}
          {!isDemo && <button className="btn btn-ghost btn-sm" onClick={logout}>Salir</button>}
        </div>
        <Nav view={view} onChange={setView} />
      </header>

      <main className="app-main">
        {views.map(v => (
          <section
            key={v.id}
            id={`view-${v.id}`}
            className={"view" + (view === v.id ? " active" : "")}
          >
            {view === v.id && v.el}
          </section>
        ))}
      </main>
    </>
  )
}

function Shell() {
  const { user, loading } = useAuth()
  const [view, setView] = useState("calendario")
  const [dbKey, setDbKey] = useState(0)

  if (loading) return <Loading />
  if (!user) return <Login />

  return (
    <DataProvider key={dbKey}>
      <Main view={view} setView={setView} onRetry={() => setDbKey(k => k + 1)} />
    </DataProvider>
  )
}

function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <Shell />
      </AuthProvider>
    </ToastProvider>
  )
}

export default App