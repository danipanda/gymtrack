import { esCardio, mevDe } from '../lib/util'
import { seriesSemana } from '../lib/store'

/* <select> con los ejercicios del catálogo agrupados (Cardio / Fuerza).
   Muestra el contador X/Y de MEV semanal salvo que se desactive. */
export default function EjercicioOptions({ ejercicios, entrenamientos, value, onChange, showMev = true, emptyLabel = null }) {
  const cardio = [], fuerza = []
  for (const e of ejercicios) (esCardio(e.tipo) ? cardio : fuerza).push(e)
  const sort = (list) => [...list].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))

  const label = (e) => {
    let txt = e.nombre
    if (esCardio(e.tipo)) txt += " ⏱"
    else if (showMev) {
      const mev = mevDe(e.grupo)
      txt += mev !== null ? ` — ${seriesSemana(entrenamientos, e.grupo)}/${mev}` : ""
    }
    return txt
  }

  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      {emptyLabel !== null && <option value="">{emptyLabel}</option>}
      {cardio.length > 0 && (
        <optgroup label="Cardio ⏱">
          {sort(cardio).map(e => <option key={e.id} value={e.id}>{label(e)}</option>)}
        </optgroup>
      )}
      {fuerza.length > 0 && (
        <optgroup label="Fuerza">
          {sort(fuerza).map(e => <option key={e.id} value={e.id}>{label(e)}</option>)}
        </optgroup>
      )}
    </select>
  )
}