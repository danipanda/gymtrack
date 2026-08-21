import { escapeHtml, formatFecha, formatNum } from '../../lib/util'

/* Gráfica de línea con SVG para la evolución de 1RM / volumen */
export default function LineChart({ puntos, nombre, titulo, frecuente }) {
  const W = 760, H = 260, padL = 54, padR = 24, padT = 18, padB = 34
  const maxVal = Math.max(...puntos.map(p => p.valor)) * 1.12
  const n = puntos.length
  const x = (i) => n === 1 ? (padL + (W - padL - padR)) / 2 : padL + (i / (n - 1)) * (W - padL - padR)
  const y = (v) => H - padB - (v / maxVal) * (H - padT - padB)

  const rango = maxVal / 4
  const grid = []
  for (let g = 0; g <= 4; g++) {
    const val = rango * g
    grid.push(
      <line key={"g" + g} x1={padL} y1={y(val)} x2={W - padR} y2={y(val)} stroke="#2c3342" strokeWidth="1" strokeDasharray="3 4" />,
      <text key={"t" + g} x={padL - 8} y={y(val) + 4} fill="#9aa4b8" fontSize="10" textAnchor="end">{Math.round(val)}</text>
    )
  }

  let d = ""
  puntos.forEach((p, i) => {
    d += `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.valor).toFixed(1)} `
  })
  const area = `${d} L${x(n - 1).toFixed(1)},${H - padB} L${x(0).toFixed(1)},${H - padB} Z`

  const esRecord = (p) => {
    const idx = puntos.indexOf(p)
    if (idx === 0) return true
    return p.valor > Math.max(...puntos.slice(0, idx).map(x => x.valor))
  }

  const dots = puntos.map((p, i) => {
    const rec = esRecord(p)
    return (
      <g key={"d" + i}>
        <circle cx={x(i)} cy={y(p.valor)} r="4.5" fill={rec ? "#ffd54a" : "#4f8cff"} stroke="#0f1117" strokeWidth="2" />
        <text x={x(i)} y={y(p.valor) - 9} fill={rec ? "#ffd54a" : "#e8ecf4"} fontSize="10.5" textAnchor="middle" fontWeight="700">{formatNum(p.valor)}</text>
        <title>{formatFecha(p.fecha)}{p.nombre ? " — " + p.nombre : ""}: {formatNum(p.valor)}</title>
      </g>
    )
  })

  const labels = puntos.map((p, i) => {
    const mostrar = n <= 8 ? true : i % Math.ceil(n / 8) === 0 || i === n - 1
    return mostrar
      ? <text key={"l" + i} x={x(i)} y={H - padB + 18} fill="#9aa4b8" fontSize="10" textAnchor="middle">{p.fecha.slice(8)}/{p.fecha.slice(5, 7)}/{p.fecha.slice(2, 4)}</text>
      : null
  })

  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet">
      {grid}
      <path d={area} fill="rgba(79,140,255,0.10)" stroke="none" />
      <path d={d.trim()} fill="none" stroke="#4f8cff" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {dots}
      {labels}
      <text x={padL} y={padT + 6} fill="#e8ecf4" fontSize="12" fontWeight="700">{frecuente ? "🔥 " : ""}{escapeHtml(nombre)} — {escapeHtml(titulo)}</text>
    </svg>
  )
}