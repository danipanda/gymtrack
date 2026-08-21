import { useData } from '../context/DataContext'

export default function Import() {
  const { importBackup, startFresh } = useData()

  function confirmarNuevo() {
    if (confirm("¿Empezar de cero? Se descartarán los datos antiguos de este navegador y se creará una cuenta nueva sin entrenamientos.")) {
      startFresh()
    }
  }

  return (
    <div className="login-wrap">
      <div className="card login-card">
        <div className="login-logo">📦</div>
        <h1 className="login-title">¿Importar tus datos?</h1>
        <p className="login-sub">
          Hemos detectado datos de la <b>app anterior</b> guardados en este navegador
          (entrenamientos, rutinas y récords). ¿Quieres subirlos a tu cuenta de GymTrack
          para tenerlos en la nube?
        </p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
          <button className="btn btn-primary" onClick={importBackup}>Importar mis datos</button>
          <button className="btn btn-ghost" onClick={confirmarNuevo}>Empezar de cero</button>
        </div>
      </div>
    </div>
  )
}