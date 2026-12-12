import { PARTES, OBJETIVO_SEMANAL, parteById } from '../../lib/util'
import cuerpo from '../../assets/cuerpo-murata.webp'

/* ============================================================
   Muñeco semanal (frente + espalda): ilustración a tinta en blanco y
   negro y, encima, una zona por parte corporal que la tiñe en modo
   "multiply" según el % de series semanales recomendadas.
   Las coordenadas de las zonas son píxeles de la ilustración
   (1216×1216); lo que se sale de la silueta lo recorta la máscara.
   ============================================================ */
const LADO = 1216

const ZONAS = {
  brazos: [
    // frente
    [222, 222, 204, 262, 196, 298, 204, 335, 204, 370, 184, 420, 156, 480, 100, 565, 55, 550, 90, 450, 130, 350, 145, 270, 170, 230],
    [406, 220, 428, 262, 435, 298, 430, 335, 436, 370, 460, 420, 484, 480, 532, 565, 577, 550, 546, 450, 508, 350, 492, 270, 462, 228],
    // espalda
    [806, 226, 790, 262, 785, 300, 792, 340, 788, 385, 768, 430, 748, 480, 694, 580, 645, 570, 686, 440, 722, 330, 730, 270, 760, 230],
    [1012, 224, 1026, 262, 1022, 300, 1016, 345, 1022, 390, 1048, 440, 1073, 490, 1130, 578, 1176, 570, 1136, 440, 1098, 330, 1084, 270, 1055, 230]
  ],
  pecho: [
    [306, 226, 260, 222, 222, 222, 204, 262, 196, 298, 212, 335, 250, 347, 285, 336, 305, 312],
    [308, 226, 350, 220, 406, 220, 428, 262, 435, 298, 420, 333, 380, 345, 335, 336, 311, 312]
  ],
  core: [
    [204, 332, 212, 335, 250, 347, 285, 336, 305, 312, 311, 312, 335, 336, 380, 345, 420, 333, 428, 332, 428, 375, 408, 425, 412, 484, 310, 493, 216, 484, 220, 430, 206, 375]
  ],
  espalda: [
    [870, 178, 806, 226, 790, 262, 785, 300, 790, 370, 814, 420, 814, 484, 908, 486, 1006, 484, 1006, 420, 1020, 370, 1022, 300, 1026, 262, 1012, 224, 945, 180, 908, 172]
  ],
  "pierna-anterior": [
    [186, 618, 245, 642, 304, 650, 300, 690, 276, 760, 262, 808, 235, 828, 206, 800, 186, 792, 168, 730, 174, 660],
    [446, 618, 385, 643, 323, 648, 325, 690, 350, 745, 366, 800, 395, 831, 424, 790, 448, 797, 460, 730, 454, 660],
    [176, 882, 212, 868, 248, 880, 250, 940, 226, 1010, 213, 1088, 163, 1078, 155, 950],
    [388, 882, 420, 866, 458, 868, 486, 925, 480, 1085, 430, 1088, 414, 1000, 390, 950]
  ],
  "pierna-posterior": [
    [778, 625, 840, 650, 905, 652, 892, 710, 866, 775, 850, 835, 808, 830, 764, 846, 766, 740, 772, 660],
    [1040, 625, 980, 650, 914, 652, 925, 705, 950, 775, 966, 835, 1010, 830, 1054, 846, 1054, 740, 1052, 660],
    [762, 862, 800, 848, 838, 868, 838, 955, 808, 1015, 792, 1098, 746, 1098, 738, 945],
    [974, 868, 1012, 848, 1054, 862, 1078, 935, 1074, 1098, 1024, 1098, 1010, 1015, 978, 955]
  ]
}

const CORAZON = "M608 190 C570 158 540 132 540 96 C540 66 562 48 583 48 C596 48 604 56 608 66 C612 56 620 48 633 48 C654 48 676 66 676 96 C676 132 646 158 608 190 Z"

/* Contorno cerrado y suave (Catmull-Rom → Bézier) a partir de [x, y, x, y, …] */
function contorno(nums) {
  const p = []
  for (let i = 0; i < nums.length; i += 2) p.push([nums[i], nums[i + 1]])
  const n = p.length
  const r = (v) => Math.round(v * 10) / 10
  let d = `M${p[0][0]} ${p[0][1]}`
  for (let i = 0; i < n; i++) {
    const a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n], e = p[(i + 2) % n]
    d += ` C${r(b[0] + (c[0] - a[0]) / 8)} ${r(b[1] + (c[1] - a[1]) / 8)} ${r(c[0] - (e[0] - b[0]) / 8)} ${r(c[1] - (e[1] - b[1]) / 8)} ${c[0]} ${c[1]}`
  }
  return d + " Z"
}

const TRAZOS = Object.entries(ZONAS).map(([zona, formas]) => [zona, formas.map(contorno)])

/* 0 → rojo, 1 → verde pasando por naranja y amarillo */
const STOPS = [[239, 68, 68], [249, 115, 22], [250, 204, 21], [34, 197, 94]]
export function colorRatio(ratio) {
  const t = Math.max(0, Math.min(1, ratio)) * (STOPS.length - 1)
  const i = Math.min(Math.floor(t), STOPS.length - 2)
  const f = t - i
  const c = STOPS[i].map((v, k) => Math.round(v + (STOPS[i + 1][k] - v) * f))
  return `rgb(${c[0]},${c[1]},${c[2]})`
}

function Zona({ id, trazos, color, sel, onParte, className = "" }) {
  return (
    <g className={"zona " + className + (sel === id ? " sel" : "")} data-parte={id} onClick={() => onParte?.(id)}>
      <title>{parteById(id).nombre}</title>
      {trazos.map(d => <path key={d} d={d} fill={color} />)}
    </g>
  )
}

export default function MurataBody({ total, sel, onParte }) {
  const colores = {}
  PARTES.forEach(p => {
    colores[p.id] = colorRatio((total[p.id]?.series || 0) / (OBJETIVO_SEMANAL[p.id] || 1))
  })

  return (
    <div className="cuerpo-body">
      <svg viewBox={`0 0 ${LADO} ${LADO + 60}`} role="img" aria-label="Muñeco de progreso semanal, de frente y de espalda">
        <defs>
          <mask id="cuerpo-silueta" style={{ maskType: "alpha" }}>
            <image href={cuerpo} width={LADO} height={LADO} />
          </mask>
        </defs>
        <image href={cuerpo} width={LADO} height={LADO} />
        <g className="zonas" mask="url(#cuerpo-silueta)">
          {TRAZOS.map(([id, trazos]) => (
            <Zona key={id} id={id} trazos={trazos} color={colores[id]} sel={sel} onParte={onParte} />
          ))}
        </g>
        <Zona id="cardio" className="corazon" trazos={[CORAZON]} color={colores.cardio} sel={sel} onParte={onParte} />
        <text x="310" y={LADO + 46} fontSize="42" fill="#9aa4b8" textAnchor="middle">Frente</text>
        <text x="908" y={LADO + 46} fontSize="42" fill="#9aa4b8" textAnchor="middle">Espalda</text>
      </svg>
      <div className="cuerpo-legend">
        {PARTES.map(p => (
          <button key={p.id} type="button" className={"cuerpo-row" + (sel === p.id ? " sel" : "")} onClick={() => onParte?.(p.id)}>
            <span className="sw" style={{ background: colores[p.id] }} />
            <span className="nm">{p.icono} {p.nombre}</span>
            <span className="vl">{total[p.id]?.series || 0}/{OBJETIVO_SEMANAL[p.id]}</span>
          </button>
        ))}
        <div className="cuerpo-scale" title="0% → 100% de las series semanales recomendadas" />
        <div className="muted" style={{ fontSize: 11, display: "flex", justifyContent: "space-between" }}>
          <span>0%</span><span>100%</span>
        </div>
      </div>
    </div>
  )
}
