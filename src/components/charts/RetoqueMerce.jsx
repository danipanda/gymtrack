/* ============================================================
   Retoque del muñeco para Dani Mercé: canas, entradas y gafas de pasta
   oscuras sobre la misma lámina (coordenadas en píxeles de la ilustración).
   Las canas aclaran solo los píxeles oscuros dentro de la zona del pelo:
   la versión aclarada se anula en los tonos claros y se combina con
   "lighten", así la piel y el fondo no cambian.
   ============================================================ */
export default function RetoqueMerce({ imagen, lado }) {
  return (
    <g className="retoque-merce" pointerEvents="none">
      <defs>
        <filter id="merce-canas" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feColorMatrix in="SourceGraphic" type="matrix" result="gris"
            values="0.33 0.33 0.33 0 0  0.33 0.33 0.33 0 0  0.33 0.33 0.33 0 0  0 0 0 1 0" />
          <feComponentTransfer in="gris" result="claro">
            <feFuncR type="table" tableValues="0.20 0.38 0.55 0.62 0 0 0 0 0 0" />
            <feFuncG type="table" tableValues="0.20 0.38 0.55 0.62 0 0 0 0 0 0" />
            <feFuncB type="table" tableValues="0.21 0.39 0.57 0.64 0 0 0 0 0 0" />
          </feComponentTransfer>
          <feBlend in="claro" in2="SourceGraphic" mode="lighten" />
        </filter>
        <filter id="merce-suave"><feGaussianBlur stdDeviation="1.6" /></filter>
        <clipPath id="merce-pelo">
          <path d="M236 0 L372 0 L372 100 L347 100 L346 72 L258 72 L258 100 L236 100 Z" />
          <path d="M775 0 L935 0 L935 100 L910 100 L905 140 L880 166 L820 166 L805 140 L800 100 L775 100 Z" />
        </clipPath>
        <linearGradient id="merce-sien">
          <stop offset="0" stopColor="#ffcbb1" />
          <stop offset="1" stopColor="#e6ab8e" />
        </linearGradient>
      </defs>
      {/* Canas */}
      <image href={imagen} width={lado} height={lado} clipPath="url(#merce-pelo)" filter="url(#merce-canas)" />
      {/* Entradas */}
      <g filter="url(#merce-suave)">
        <path fill="#ffcbb1" d="M262 60 C263 48 268 38 278 31 C284 34 288 42 287 50 C285 56 280 58 274 59 Z" />
        <path fill="url(#merce-sien)" d="M340 60 C339 48 334 38 324 31 C318 34 314 42 315 50 C317 56 322 58 328 59 Z" />
      </g>
      {/* Gafas de pasta */}
      <g fill="none" stroke="#1d1a19" strokeLinejoin="round" strokeLinecap="round">
        <rect x="263" y="90" width="31" height="20" rx="5" strokeWidth="2.4" />
        <rect x="307" y="90" width="31" height="20" rx="5" strokeWidth="2.4" />
        <path d="M264 90.5 L293 90.5 M308 90.5 L337 90.5" strokeWidth="3.4" />
        <path d="M294 95 C297 92.5 304 92.5 307 95" strokeWidth="2" />
        <path d="M263 94 L251 92.5 M338 94 L351 92.5" strokeWidth="2.4" />
      </g>
      <g fill="rgba(255,255,255,.18)">
        <path d="M267 93 L275 93 L268 103 Z" />
        <path d="M311 93 L319 93 L312 103 Z" />
      </g>
    </g>
  )
}
