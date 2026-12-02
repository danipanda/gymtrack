import { PARTES, escapeHtml, formatNum } from '../../lib/util'

const N = PARTES.length // 7
const W = 580, H = 540
const cx = W / 2, cy = H / 2 - 4
const R = 168, labelR = R + 34
const CAP_CARDIO_SERIES = 12 // tope cardio: 12 series/mes

const ang = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / N
const px = (i, r) => cx + r * Math.cos(ang(i))
const py = (i, r) => cy + r * Math.sin(ang(i))

function fmtVolumen(v, id) {
  if (!v) return "0"
  if (id === "cardio") return `${formatNum(v)} min`
  return `${formatNum(v)} kg`
}

/* Heptágono de series por parte corporal (eje = nº de series) */
export default function Heptagon({ total, prev, onParte }) {
  const partesFuerza = PARTES.filter(p => p.id !== "cardio")
  const maxFuerza = Math.max(...partesFuerza.map(p => total[p.id]?.series || 0), 1)
  const cardioSeries = total.cardio?.series || 0
  const sobreMax = cardioSeries > CAP_CARDIO_SERIES

  const ratioDe = (p) => p.id === "cardio"
    ? Math.min(cardioSeries / CAP_CARDIO_SERIES, 1)
    : (total[p.id]?.series || 0) / maxFuerza

  const tienePrev = prev && PARTES.some(p => (prev[p.id]?.series || 0) > 0)

  const grid = []
  ;[0.25, 0.5, 0.75, 1].forEach(l => {
    let pts = ""
    for (let i = 0; i < N; i++) pts += `${px(i, R * l).toFixed(1)},${py(i, R * l).toFixed(1)} `
    grid.push(
      <polygon key={"grid" + l} points={pts.trim()} fill="none" stroke="#2c3342" strokeWidth="1" strokeDasharray="3 4" />
    )
  })
  for (let i = 0; i < N; i++) {
    grid.push(
      <line key={"eje" + i} x1={cx} y1={cy} x2={px(i, R).toFixed(1)} y2={py(i, R).toFixed(1)} stroke="#2c3342" strokeWidth="1" />
    )
  }

  let pts = ""
  const dots = []
  const labels = []
  const prevPts = []

  if (tienePrev) {
    PARTES.forEach((p, i) => {
      const r = (p.id === "cardio"
        ? Math.min((prev[p.id]?.series || 0) / CAP_CARDIO_SERIES, 1)
        : (prev[p.id]?.series || 0) / maxFuerza) * R
      prevPts.push(`${px(i, r).toFixed(1)},${py(i, r).toFixed(1)}`)
    })
  }

  PARTES.forEach((p, i) => {
    const r = ratioDe(p) * R
    const X = px(i, r), Y = py(i, r)
    pts += `${X.toFixed(1)},${Y.toFixed(1)} `
    dots.push(
      <circle key={"dot" + i} style={{ cursor: onParte ? "pointer" : undefined }} onClick={() => onParte?.(p.id)} cx={X.toFixed(1)} cy={Y.toFixed(1)} r="4" fill="#22d3a7" stroke="#0f1117" strokeWidth="2" />
    )

    const LX = px(i, labelR), LY = py(i, labelR)
    const cosA = Math.cos(ang(i)), sinA = Math.sin(ang(i))
    const anchor = cosA < -0.2 ? "end" : cosA > 0.2 ? "start" : "middle"
    const dy = sinA < -0.2 ? -6 : sinA > 0.2 ? 22 : 10
    const ser = total[p.id]?.series || 0
    const vol = total[p.id]?.volumen || 0
    const textoValor = ser
      ? `${ser} series - ${fmtVolumen(vol, p.id)}`
      : "—"
    const colorValor = p.id === "cardio" && sobreMax ? "#f59e0b" : (ser ? "#22d3a7" : "#5a6376")
    labels.push(
      <g key={"lab" + i} data-parte={p.id} style={{ cursor: onParte ? "pointer" : undefined }} onClick={() => onParte?.(p.id)}>
        <text x={LX.toFixed(1)} y={(LY + dy).toFixed(1)} fill="#e8ecf4" fontSize="12.5" fontWeight="700" textAnchor={anchor}>{p.icono} {escapeHtml(p.nombre)}</text>
        <text x={LX.toFixed(1)} y={(LY + dy + 15).toFixed(1)} fill={colorValor} fontSize="11" fontWeight="600" textAnchor={anchor}>{textoValor}</text>
      </g>
    )
  })

  return (
    <>
      <div className="chart-wrap" style={{ display: "flex", justifyContent: "center" }}>
        <svg viewBox={`0 0 ${W} ${H}`} style={{ maxWidth: 560, width: "100%", minWidth: 0 }}>
          {grid}
          {tienePrev && (
            <polygon points={prevPts.join(" ")} fill="rgba(148,163,184,0.30)" stroke="rgba(148,163,184,0.45)" strokeWidth="1.5" strokeLinejoin="round" strokeDasharray="4 3" />
          )}
          <polygon points={pts.trim()} fill="rgba(34,211,167,0.18)" stroke="#22d3a7" strokeWidth="2" strokeLinejoin="round" />
          {dots}
          {labels}
        </svg>
      </div>
      <p className="muted" style={{ fontSize: 12, marginTop: 6 }}>
        Eje = nº de series del mes. Etiqueta: series - volumen (fuerza en kg, cardio en min). Fuerza relativa al máximo del mes; cardio: 100% del eje = 12 series.
        {tienePrev ? " El polígono gris punteado es el mes anterior." : ""}
        {onParte ? " Pulsa una parte para ver los ejercicios contabilizados." : ""}
      </p>
      {sobreMax && (
        <p className="muted" style={{ fontSize: 12.5, marginTop: 6, color: "#f59e0b" }}>
          ⚠ Superas el máximo recomendado de cardio (12 series/mes): {cardioSeries} series este mes.
        </p>
      )}
    </>
  )
}
