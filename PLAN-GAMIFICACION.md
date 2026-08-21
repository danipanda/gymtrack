# PLAN-GAMIFICACION.md — Gamificación de GymTrack

> Documento de ejecución. No implementa código; especifica todos los cambios
> para aplicarlos en orden. Principio fundamental: **simplicidad**.
> Sin parte social, sin monedas dobles, sin notificaciones, sin tablas de ranking.

---

## 1. Concepto

- **Una sola moneda**: XP (puntos de experiencia).
- **Niveles** (10) derivados del XP total, con nombre y barra de progreso.
- **Rachas**: días consecutivos entrenando.
- **Logros / insignias**: catálogo de ~47 logros. La mayoría **se derivan de los
  datos** (`entrenamientos`, `ejercicios`, `rutinas`) como funciones puras;
  solo 3 dependen de acciones de UI y se guardan como flags.
- **Celebraciones**: toast + pequeño efecto CSS al desbloquear logros y récords.
  Sin librerías nuevas.

Lo que **NO** se añade: amigos, compartir, ranking, notificaciones push,
multijugador, monedas de compra, tienda compleja.

---

## 2. Regla de oro de persistencia

- **Derivado de los datos (no se guarda)**: XP total, nivel, progreso, racha
  actual, racha máxima, logros desbloqueados, contadores (volumen, reps,
  series, días).
- **Solo se persiste** un documento pequeño `users/{uid}/datos/gamificacion`
  (Firestore) y su equivalente en localStorage en modo demo
  (clave `gymtrack_demo_gamificacion`), con la forma:

```json
{
  "celebrated": ["racha-7", "volumen-5000"],
  "flags": { "exportarCsv": true, "respaldo": true, "importar": true },
  "tema": "clasico"
}
```

- `celebrated` = logros ya celebrados (para el toast de "nuevo logro" una sola vez).
- `flags` = logros no derivables (acciones de UI).
- `tema` = tema visual elegido (opcional, fase 4).

Las reglas de Firestore actuales ya permiten `users/{uid}/{document=**}`
→ el documento nuevo **no requiere cambiar `firestore.rules`**.

---

## 3. Fórmulas (funciones puras, módulo nuevo `src/lib/gamification.js`)

### 3.1 XP por entrenamiento (determinista, se recalcula siempre igual)

Para cada sesión (`entrenamientos`), sumando:

| Concepto | XP |
|---|---|
| Base por sesión | `+10` |
| Por ejercicio distinto en la sesión | `+2` cada uno |
| Por serie válida (peso>0 y reps>0) | `2 + floor(volumenSerie / 50)` donde `volumenSerie = cardio ? peso : peso * reps` |
| Por serie con RPE ≥ 8 | `+2` |
| Bonus de racha en la fecha de la sesión | `min(rachaDias, 6) * 5` |
| MEV cumplido esa semana | `+10` por ejercicio con MEV cumplido, tope `+30` |

Nota: usar funciones existentes como referencia:
`num`, `esCardio` (`src/lib/util.js`), `seriesSemana` (`src/lib/store.js`),
`mevDe` (`src/lib/util.js`).

### 3.2 XP de logros

- Cada logro otorga un bonus **único** de XP (ver catálogo, columna XP).
- El XP total = `XP sesiones + Σ(bonus de logros cumplidos)`.
  Es determinista: los logros ya cumplidos siempre suman, aunque el toast de
  celebración solo salga una vez (controlado por `celebrated`).

### 3.3 Niveles

| Nivel | Umbral XP | Nombre |
|---|---|---|
| 1 | 0 | Iniciado |
| 2 | 250 | Aprendiz |
| 3 | 600 | Constante |
| 4 | 1.200 | Atleta |
| 5 | 2.200 | Fuerte |
| 6 | 3.700 | Competidor |
| 7 | 5.800 | Élite |
| 8 | 8.500 | Bestia |
| 9 | 12.500 | Leyenda |
| 10 | 18.000 | Titán |

Progreso dentro del nivel: `(xp - umbralAnterior) / (umbralActual - umbralAnterior)`.

### 3.4 Rachas

- Racha actual: días consecutivos terminando en el día de la última sesión
  (si la última sesión fue ayer u hoy; si es más antigua → 0).
- Racha máxima: mayor racha histórica.
- "Regreso": primera sesión tras ≥14 días sin entrenar (logro).

---

## 4. Catálogo de logros

Formato: `id — Nombre — condición — XP`

### Primeros pasos (7)
1. `primer-entreno` — Realiza tu primer entrenamiento — `entrenamientos.length ≥ 1` — 50
2. `primera-estrella` — Consigue tu primera estrella ⭐ — `Σ estrellas ≥ 1` — 75
3. `primer-rutina` — Crea tu primera rutina — `rutinas.length ≥ 1` — 50
4. `primer-mev` — Cumple tu MEV semanal por primera vez — al menos un ejercicio con MEV cumplido en alguna semana — 75
5. `ejercicio-propio` — Crea un ejercicio personalizado — algún ejercicio con `id` no prefijado `ex-` — 50
6. `primer-cardio` — Haz una sesión de cardio — alguna sesión con ejercicio `tipo === "cardio"` — 50
7. `primera-foto` — Guarda un entrenamiento con foto — algún `entrenamiento.foto` no vacío — 50

### Constancia y rachas (11)
8. `racha-3` — Entrena 3 días seguidos — 75
9. `racha-7` — 7 días seguidos — 150
10. `racha-14` — 14 días seguidos — 300
11. `racha-30` — 30 días seguidos — 600
12. `semana-3` — Entrena 3 días en una misma semana — 75
13. `semana-5` — Entrena 5 días en una misma semana — 150
14. `lunes-4` — Entrena ≥1 vez por semana durante 4 semanas consecutivas — 150
15. `dias-30` — Entrena en 30 días distintos en total — 150
16. `dias-100` — Entrena en 100 días distintos — 400
17. `mes-4` — Completa 4 sesiones en un mismo mes — 75
18. `regreso` — Vuelve a entrenar tras 14+ días sin hacerlo — 100

### Volumen y trabajo (10)
19. `volumen-5000` — 5.000 kg de volumen acumulado — 75
20. `volumen-50000` — 50.000 kg — 300
21. `volumen-mes-10000` — 10.000 kg en un solo mes — 150
22. `reps-1000` — 1.000 repeticiones acumuladas — 75
23. `reps-mes-500` — 500 repeticiones en un mes — 100
24. `series-100` — 100 series registradas — 100
25. `series-1000` — 1.000 series — 400
26. `maraton-20` — 20+ series en una sola sesión — 150
27. `mev-4` — Cumple el MEV en 4 semanas distintas — 150
28. `mev-12` — Cumple el MEV en 12 semanas distintas — 400

### Récords (10)
29. `estrella-10` — 10 estrellas ⭐ en total — 150
30. `estrella-50` — 50 estrellas — 500
31. `batir-1rm` — Bate un récord de 1RM (estrella tipo `"1RM"`) — 100
32. `records-semana` — Bate 3 récords en una misma semana — 150
33. `racha-records` — Bate un récord en 3 sesiones consecutivas — 300
34. `rm-60` — Alcanza 60 kg de 1RM en cualquier ejercicio — 100
35. `rm-80` — 80 kg — 150
36. `rm-100` — 100 kg — 250
37. `rm-120` — 120 kg — 350
38. `rm-140` — 140 kg — 500

### Variedad y catálogo (6)
39. `variedad-5` — Entrena 5 ejercicios distintos — 75
40. `variedad-15` — Entrena 15 ejercicios distintos — 200
41. `grupos-5` — Entrena en 5 grupos musculares distintos — 100
42. `grandes-3` — Registra los "tres grandes" (Sentadilla, Press de banca, Peso muerto) — los 3 ids `ex-sentadilla`, `ex-pressbanca`, `ex-peso-muerto` con datos — 150
43. `ejerc-50` — 50 series en un mismo ejercicio — 150

### Datos y exportación (3) — requieren flags de UI (se persisten en `flags`)
44. `exportar-csv` — Descarga un entrenamiento en CSV — flag `exportarCsv` — 25
45. `respaldo` — Descarga un respaldo JSON — flag `respaldo` — 25
46. `importar` — Importa un respaldo — flag `importar` — 50

**Total: 46 logros.**

---

## 5. Cambios de código (por archivo)

> Solo especificación. No se modifica nada hasta dar luz verde a la ejecución.

### 5.1 NUEVO `src/lib/gamification.js` (módulo puro, sin DOM)
- Catálogo `LOGROS` (array con `{ id, nombre, descripcion, xp, tipo: "derivado" | "flag" }`).
- `totalXP(entrenamientos, ejercicios)` → número (sesiones + logros).
- `nivel(xp)` → `{ nivel, nombre, xpNivel, xpSiguiente, progreso }`.
- `rachaActual(entrenamientos)`, `rachaMaxima(entrenamientos)`.
- `logrosDesbloqueados(data)` → lista de logros cumplidos (derivados).
- `esLogroFlag(id)` y helpers de contadores (volumen total, reps total, series,
  días distintos, grupos usados, 1RM por ejercicio, récords por semana,
  MEV por semana) reutilizando `util.js` / `store.js`.

### 5.2 `src/lib/db.js`
- `loadGamificacion(uid)` y `saveGamificacion(uid, g)`:
  - Firestore: doc `users/{uid}/datos/gamificacion` (`setDoc` con merge / `getDoc`).
  - Demo: localStorage `gymtrack_demo_gamificacion`.
- Devolver forma por defecto si no existe.

### 5.3 `src/context/DataContext.jsx`
- Cargar `gamificacion` junto a `data` (mismo patrón load/caché).
- Exponer en el contexto:
  - `gamificacion` (estado persistido).
  - `marcarCelebrado(ids)` y `marcarFlag(clave)`.
  - Derivados `useMemo`: `xp`, `nivel`, `racha`, `logros`, `nuevosLogros`.
- Detección de nuevos logros: tras cada cambio de `data`, comparar
  `logrosDesbloqueados(data)` + logros-flag con `gamificacion.celebrated`;
  los nuevos → toast + `marcarCelebrado`.

### 5.4 `src/App.jsx`
- En la cabecera (junto al avatar): `Nivel N · Nombre` + barra de progreso fina
  (porcentaje dentro del nivel).

### 5.5 `src/views/Progreso.jsx`
- Nueva sección "🏅 Logros" (X/46): rejilla de insignias.
  - Desbloqueadas: color + nombre + descripción + "+XP".
  - Bloqueadas: atenuadas con 🔒 (sin revelar la condición exacta para mantener
    curiosidad; solo categoría). 
  - Orden por fecha de desbloqueo (derivada del primer entrenamiento que
    cumple la condición).

### 5.6 `src/views/Entrenamiento.jsx`
- Al finalizar sesión: toast `"+NNN XP · Nivel N"`.
- Reusar el modal de récords existente; sumar confeti CSS (sin librería) si hay
  estrellas nuevas o logro nuevo.

### 5.7 `src/views/Historial.jsx`
- Tras exportar CSV → `marcarFlag("exportarCsv")`.
- Tras exportar respaldo → `marcarFlag("respaldo")`.
- Tras importar respaldo → `marcarFlag("importar")`.

### 5.8 `src/index.css`
- Estilos: barra de nivel en cabecera, tarjetas de logro (grid), estado bloqueado,
  animación de confeti (keyframes CSS), toast especial de logro.

### 5.9 `src/context/ToastContext.jsx` (opcional)
- Variante visual de toast para logros (icono 🏅 y duración algo mayor).

### 5.10 `firestore.rules`
- **Sin cambios** (el wildcard `users/{uid}/{document=**}` ya cubre el nuevo doc).

---

## 6. Orden de ejecución (fases)

1. **Fase A — Motor puro**: crear `src/lib/gamification.js` + tests unitarios
   (node, con un dataset de ejemplo tipo `datos-ejemplo.json`): totalXP,
   niveles, rachas, logros derivados, MEV, 1RM. Sin UI.
2. **Fase B — UI base**: cabecera (nivel + barra), sección Logros en Progreso,
   toasts de celebración, `+NNN XP` al finalizar.
3. **Fase C — Persistencia**: `loadGamificacion/saveGamificacion` (Firestore +
   demo) + flags de Historial (exportar CSV, respaldo, importar).
4. **Fase D (opcional) — Temas**: 3 temas desbloqueables por nivel usando las
   variables CSS existentes (`--bg`, `--card`, `--accent`…), selector en
   Progreso o cabecera. Se guarda en `gamificacion.tema`.
5. **Fase E — Verificación**: ampliar `scripts/smoke.mjs` (comprobar barra de
   nivel, sección Logros, persistencia demo) + `npm run build` + deploy.

Cada fase es desplegable por separado; no hace falta esperar a las siguientes.

---

## 7. Riesgos y decisiones

- **Anti-trampa**: XP tope por sesión implícito (volumen real); los logros
  clave (MEV, 1RM, rachas) recompensan comportamiento real. No hay "grind" de
  series vacías (solo series válidas suman).
- **Simpleza UI**: solo 3 añadidos visibles (barrita cabecera, sección Logros,
  toasts). Nada más.
- **Privacidad**: sin parte social; nada se comparte.
- **Rendimiento**: todo derivado en `useMemo`; datasets de decenas de sesiones
  → sin coste perceptible.
- **Migración**: usuarios existentes con datos → XP/logros/rachas se calculan
  retroactivamente al desplegar (no se pierde nada).
