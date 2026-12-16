import { PARTES, OBJETIVO_SEMANAL, parteById } from '../../lib/util'
import cuerpo from '../../assets/cuerpo-murata.webp'
import cuerpoGris from '../../assets/cuerpo-murata-gris.webp'
import RetoqueMerce from './RetoqueMerce'

const RETOQUES = { merce: RetoqueMerce }

/* ============================================================
   Muñeco semanal (frente + espalda): ilustración en color y, encima, una
   zona por parte corporal. Dentro de las zonas se pinta la versión en gris
   (piel clara, pantalón aclarado) y se tiñe en modo "multiply" según el %
   de series semanales recomendadas, para que el tono de piel no lo altere.
   Las coordenadas de las zonas son píxeles de la ilustración
   (1216×1216); lo que se sale de la silueta lo recorta la máscara.
   ============================================================ */
const LADO = 1216

const ZONAS = {
  brazos: [
    // frente
    [225, 228, 203, 262, 190, 305, 205, 362, 207, 400, 202, 440, 170, 510, 115, 566, 70, 556, 85, 500, 120, 420, 150, 340, 150, 270, 180, 230],
    [405, 226, 415, 262, 412, 310, 413, 345, 414, 400, 428, 450, 455, 520, 495, 582, 535, 572, 530, 480, 500, 380, 485, 290, 455, 230],
    // espalda
    [745, 234, 722, 270, 715, 305, 735, 350, 742, 390, 728, 460, 712, 510, 692, 560, 645, 556, 645, 480, 660, 420, 680, 330, 690, 270, 712, 236],
    [945, 232, 945, 270, 932, 305, 935, 350, 945, 410, 968, 480, 1010, 550, 1060, 606, 1100, 578, 1070, 480, 1020, 370, 1010, 280, 985, 240]
  ],
  pecho: [
    [286, 232, 225, 228, 203, 262, 190, 305, 205, 362, 240, 360, 275, 342, 286, 328],
    [286, 232, 405, 226, 415, 262, 412, 310, 408, 330, 380, 352, 340, 362, 303, 348, 286, 328]
  ],
  core: [
    [205, 362, 240, 360, 275, 342, 286, 328, 303, 348, 340, 362, 380, 352, 408, 330, 413, 345, 418, 400, 402, 440, 402, 498, 300, 512, 198, 499, 196, 440, 205, 400]
  ],
  espalda: [
    [832, 182, 790, 205, 745, 234, 722, 270, 715, 305, 735, 350, 738, 400, 762, 450, 762, 499, 860, 502, 958, 503, 958, 440, 950, 410, 935, 350, 932, 305, 945, 270, 945, 232, 895, 200]
  ],
  "pierna-anterior": [
    [180, 536, 250, 540, 268, 540, 270, 655, 289, 745, 275, 775, 272, 850, 262, 920, 248, 1000, 240, 1080, 180, 1060, 172, 900, 178, 830, 165, 770, 150, 740],
    [268, 540, 286, 540, 408, 536, 430, 640, 445, 750, 430, 775, 435, 850, 458, 910, 455, 1000, 446, 1090, 390, 1098, 388, 1030, 366, 900, 340, 830, 325, 775, 289, 745, 270, 655]
  ],
  "pierna-posterior": [
    [760, 525, 811, 528, 829, 528, 823, 640, 852, 690, 856, 750, 835, 765, 805, 850, 790, 950, 770, 1060, 768, 1085, 735, 1092, 705, 1085, 695, 940, 720, 830, 732, 755, 715, 745, 740, 620],
    [829, 528, 847, 528, 962, 525, 990, 640, 1005, 750, 988, 765, 985, 860, 992, 1000, 984, 1110, 968, 1145, 915, 1132, 890, 980, 885, 870, 870, 770, 856, 750, 852, 690, 823, 640]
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

export default function MurataBody({ total, sel, onParte, variante }) {
  const Retoque = RETOQUES[variante]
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
          <clipPath id="cuerpo-zonas">
            {TRAZOS.flatMap(([, trazos]) => trazos.map(d => <path key={d} d={d} />))}
          </clipPath>
        </defs>
        <image href={cuerpo} width={LADO} height={LADO} />
        <image href={cuerpoGris} width={LADO} height={LADO} clipPath="url(#cuerpo-zonas)" />
        {Retoque && <Retoque imagen={cuerpo} lado={LADO} />}
        <g className="zonas" mask="url(#cuerpo-silueta)">
          {TRAZOS.map(([id, trazos]) => (
            <Zona key={id} id={id} trazos={trazos} color={colores[id]} sel={sel} onParte={onParte} />
          ))}
        </g>
        <Zona id="cardio" className="corazon" trazos={[CORAZON]} color={colores.cardio} sel={sel} onParte={onParte} />
        <text x="290" y={LADO + 46} fontSize="42" fill="#9aa4b8" textAnchor="middle">Frente</text>
        <text x="855" y={LADO + 46} fontSize="42" fill="#9aa4b8" textAnchor="middle">Espalda</text>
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
