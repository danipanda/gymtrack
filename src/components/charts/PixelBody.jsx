import { PARTES, OBJETIVO_SEMANAL, escapeHtml, parteById } from '../../lib/util'

/* ============================================================
   Muñeco pixel art (frente + espalda) coloreado por parte corporal
   según el % de series semanales recomendadas alcanzado.
   Cada mapa es la mitad izquierda (10 px); se refleja para el resto.
   Minúscula = color base, MAYÚSCULA = sombra.
   ============================================================ */

const FRENTE = [
  "......rrrr",
  ".....rrrrr",
  ".....rrrrr",
  ".....hhhhh",
  ".....hehhh",
  ".....hhhhh",
  "......hhhh",
  ".......hhh",
  "...aaacccc",
  "..aaaacccc",
  "..AaaaCccc",
  "..Aaa.Cccc",
  "..Aaa.cccc",
  "..Aaa.Kkkk",
  "..Aa..Kkkk",
  ".Aaa..Kkkk",
  ".Aaa..Kkkk",
  ".Aa...Kkkk",
  ".hh...ssss",
  ".hh...Ssss",
  "......Qqq.",
  "......Qqq.",
  "......Qqq.",
  "......Qqq.",
  "......Qqq.",
  "......hhh.",
  "......Hhh.",
  "......Hhh.",
  "......Hhh.",
  "......Hhh.",
  ".....fff..",
]

const ESPALDA = [
  "......rrrr",
  ".....rrrrr",
  ".....rrrrr",
  ".....rrrrr",
  ".....rrrrr",
  ".....hhhhh",
  "......hhhh",
  ".......hhh",
  "...aaabbbb",
  "..aaaabbbb",
  "..AaaaBbbb",
  "..Aaa.Bbbb",
  "..Aaa.Bbbb",
  "..Aaa.Bbbb",
  "..Aa..Bbbb",
  ".Aaa..Bbbb",
  ".Aaa..Bbbb",
  ".Aa...Bbbb",
  ".hh...Pppp",
  ".hh...Pppp",
  "......Ppp.",
  "......Ppp.",
  "......Ppp.",
  "......Ppp.",
  "......Ppp.",
  "......Ppp.",
  "......Ppp.",
  "......Ppp.",
  "......Hhh.",
  "......Hhh.",
  ".....fff..",
]

const CORAZON = [
  ".xx.xx.",
  "xxxxxxx",
  "xxxxxxx",
  ".xxxxx.",
  "..xxx..",
  "...x...",
]

const ZONA = { a: "brazos", c: "pecho", k: "core", q: "pierna-anterior", p: "pierna-posterior", b: "espalda", x: "cardio" }
const FIJO = { r: "#3b2a1e", h: "#d9a066", e: "#1a1a1a", s: "#2b3550", f: "#111827" }

const mirror = (rows) => rows.map(r => r + [...r].reverse().join(""))

/* 0 → rojo, 1 → verde pasando por naranja y amarillo */
const STOPS = [[239, 68, 68], [249, 115, 22], [250, 204, 21], [34, 197, 94]]
export function colorRatio(ratio) {
  const t = Math.max(0, Math.min(1, ratio)) * (STOPS.length - 1)
  const i = Math.min(Math.floor(t), STOPS.length - 2)
  const f = t - i
  const c = STOPS[i].map((v, k) => Math.round(v + (STOPS[i + 1][k] - v) * f))
  return `rgb(${c[0]},${c[1]},${c[2]})`
}
function sombra(rgb) {
  const m = rgb.match(/\d+/g)
  if (!m) return rgb
  return `rgb(${m.map(v => Math.round(v * 0.72)).join(",")})`
}

function pixeles(rows, ox, oy, colores, sel, onParte) {
  const porZona = {}
  const fijos = []
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch === ".") return
      const low = ch.toLowerCase()
      const shade = ch !== low
      const zona = ZONA[low]
      if (zona) {
        const fill = shade ? sombra(colores[zona]) : colores[zona]
        ;(porZona[zona] ||= []).push(<rect key={`${x}-${y}`} x={ox + x} y={oy + y} width="1.04" height="1.04" fill={fill} />)
      } else {
        const base = FIJO[low] || "#888"
        fijos.push(<rect key={`${x}-${y}`} x={ox + x} y={oy + y} width="1.04" height="1.04" fill={shade ? sombra(hexRgb(base)) : base} />)
      }
    })
  })
  return (
    <>
      {fijos}
      {Object.entries(porZona).map(([zona, rects]) => (
        <g key={zona} className={"zona" + (sel === zona ? " sel" : "")} data-parte={zona}
          onClick={() => onParte?.(zona)}>
          <title>{parteById(zona).nombre}</title>
          {rects}
        </g>
      ))}
    </>
  )
}
function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16)
  return `rgb(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255})`
}

export default function PixelBody({ total, sel, onParte }) {
  const ratios = {}
  const colores = {}
  PARTES.forEach(p => {
    const obj = OBJETIVO_SEMANAL[p.id] || 1
    ratios[p.id] = (total[p.id]?.series || 0) / obj
    colores[p.id] = colorRatio(ratios[p.id])
  })

  const W = 20 * 2 + 3
  return (
    <div className="pixel-body">
      <svg viewBox={`-1 -1 ${W + 2} 41`} aria-label="Muñeco de progreso semanal">
        {pixeles(mirror(FRENTE), 0, 0, colores, sel, onParte)}
        {pixeles(mirror(ESPALDA), 23, 0, colores, sel, onParte)}
        {pixeles(CORAZON, 18, 33, colores, sel, onParte)}
        <text x="10" y="35.5" fontSize="2.6" fill="#9aa4b8" textAnchor="middle">Frente</text>
        <text x="33" y="35.5" fontSize="2.6" fill="#9aa4b8" textAnchor="middle">Espalda</text>
      </svg>
      <div className="pixel-legend">
        {PARTES.map(p => {
          const ser = total[p.id]?.series || 0
          const obj = OBJETIVO_SEMANAL[p.id]
          return (
            <button key={p.id} type="button" className={"pixel-row" + (sel === p.id ? " sel" : "")} onClick={() => onParte?.(p.id)}>
              <span className="sw" style={{ background: colores[p.id] }} />
              <span className="nm">{p.icono} {escapeHtml(p.nombre)}</span>
              <span className="vl">{ser}/{obj}</span>
            </button>
          )
        })}
        <div className="pixel-scale" title="0% → 100% de las series semanales recomendadas" />
        <div className="muted" style={{ fontSize: 11, display: "flex", justifyContent: "space-between" }}>
          <span>0%</span><span>100%</span>
        </div>
      </div>
    </div>
  )
}
