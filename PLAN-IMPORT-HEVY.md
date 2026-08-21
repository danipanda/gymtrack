# Plan — Importación de histórico de Hevy (CSV)

> **IMPLEMENTADO (v3).** El mapeo de grupos se decidió con el usuario (preguntas 1 a 8) y quedó fijo en `src/lib/hevy.js`: la importación es de **1 clic** (Analizar → Importar todo), sin paso manual en la app.

## 1. Fuente de datos

Export completo de Hevy (`workout_data.csv`, adjuntado en el Desktop).

- **Formato**: 14 columnas, UTF-8 sin BOM, campos entre comillas, comas y saltos de línea dentro de campos, comillas escapadas (`""`).
- **Columnas**: `title, start_time, end_time, description, exercise_title, superset_id, exercise_notes, set_index, set_type, weight_kg, reps, distance_km, duration_seconds, rpe`.
- **Fechas**: `"29 jul 2026, 18:09"` (mes en español, sin ceros a la izquierda).

### Datos reales del CSV
- **1450 filas `normal`** (todas; no hay warmup/drop) → **78 sesiones** (jul 2025 → jun 2026) → **78 títulos únicos** → **65 tras normalizar** (hay casi-duplicados).
- 355 series **sin peso** (bodyweight), 43 con **duración** (`duration_seconds`), 14 con **distancia** (`distance_km`), 1007 con **RPE**, 176 con notas.

## 2. Reglas de mapeo

### 2.1 Sesiones
- Una sesión de Hevy = un `entrenamiento` de GymTrack, agrupada por `title` + `start_time`.
- Fecha: `start_time` → `"2026-07-29"` (se ignora la hora). Dos sesiones el mismo día generan dos entrenamientos con la misma fecha (la app ya los soporta agrupados).
- Nombre del entrenamiento = `title`.
- Series ordenadas por `set_index`.

### 2.2 Series (cada fila)
| Caso | Serie resultante |
|---|---|
| `weight_kg` + `reps` | `{ peso: weight_kg, reps, rpe }` |
| sin peso + `reps` (bodyweight) | `{ peso: 0, reps, rpe }` |
| solo `duration_seconds` (Empuje de Trineo, Sprint Abdominal, Escalada, Boxeo) | cardio: `{ peso: round(sec/60,1) min, reps: 1 }` |
| solo `distance_km` | `{ peso: 0, reps: 1 }` (la distancia no se modela; se descarta) |

- `rpe` → solo si viene. `exercise_notes` y `description` → se descartan.
- `set_type`: solo `normal` (en este CSV todas las filas son `normal`).

### 2.3 Matching de ejercicios (`src/lib/hevy.js`)
Normalización: minúsculas, sin acentos, se eliminan variantes entre paréntesis (barra/máquina/mancuerna/cable/con peso añadido) y palabras de relleno, y se colapsan espacios. Después:
1. **Diccionario de sinónimos** explícito para casos conocidos del CSV real (p. ej. `Empuje De Cadera Technogym`→Empuje de cadera, `Press Militar de Pie (Barra)`→Press militar, `Triceps Rope Pushdown`→Extensión de tríceps, `Press de Piernas`→Prensa de piernas, `Dominadas Chin Up*`→Dominadas).
2. **Coincidencia directa** con nombres del catálogo.
3. **Diccionario `NUEVOS`** (mapeo nombre→grupo decidido con el usuario; 35 ejercicios, con dedup de casi-duplicados: Zancada×3, Encogimiento de hombros×2, Elevación de gemelos×2, Curl por detrás de la espalda×2).
4. **Fuzzy por tokens** (fallback) para títulos desconocidos.
5. `adivinarGrupo` como último recurso (fallback a `brazos`).

Resultado con el CSV real: **26 coincidencias**, **35 ejercicios nuevos**, 78 sesiones, 1450 series, 0 anomalías.

### 2.4 `adivinarGrupo` — siempre devuelve un grupo real
**No se añade el grupo `otros`** (no se toca `PARTES` ni el heptágono). `adivinarGrupo(nombre)` por palabras clave:
- press/mariposa/pectoral→`pecho`, remo/jalón/vuelos/dominada→`espalda`, sentadilla/zancada/prensa/pierna/gemelo/bulgara/abducción→`pierna-anterior`, peso muerto/curl de pierna/glute/cadera→`pierna-posterior`, curl/tríceps/bíceps/hombro/arnold/frances/preacher/frontal/encogimiento→`brazos`, abdominal/rueda/plancha/core/pastor→`core`, correr/boxeo/escalada/sprint→`cardio`.
- **Fallback final**: si ninguna palabra clave aplica (p. ej. `Pesa Con Una Mano`), se asigna `brazos` (nunca queda sin grupo). Los ejercicios con solo duración se marcan `tipo: cardio` (Escalada, Pastor Quieto, Pesa con una mano).

## 3. Flujo de la UI (modal en Historial)

Botón **"📥 Importar desde Hevy"** junto a los de respaldo. Modal en 2 pasos:
1. **Seleccionar archivo** (`.csv`) → **Analizar** → parseo en cliente → resumen: X sesiones · Y series · Z coinciden · W nuevos.
2. **Importar todo** → se crean los ejercicios nuevos, se insertan los entrenamientos sin duplicar y se guarda (Firestore + caché).

**Anti-duplicados**: cada entrenamiento importado lleva `origen: "hevy"`; en un re-import se omite cualquier sesión con la misma `fecha` + `nombre` (probado: re-importar el mismo CSV no duplica).

## 4. Cambios en el código

| Archivo | Cambio |
|---|---|
| `src/lib/hevy.js` **(nuevo)** | `parseCSV`, `parseHevy(csv, catalogo)` → `{ entrenamientos, ejerciciosNuevos, resumen }`, `norm`, `adivinarGrupo`, `SINONIMOS`, `NUEVOS`, fuzzy |
| `src/views/Historial.jsx` | Botón + modal `Importar desde Hevy` (Analizar → Importar todo) |
| `src/context/DataContext.jsx` | Acción `importarHevy(entrenamientos, ejerciciosNuevos)`: crea ejercicios nuevos (dedupe por nombre), reasigna ids `nuevo:`, evita duplicar sesiones, guarda |
| `src/index.css` | (sin cambios; reutiliza `.modal`, `.card`, `.field`) |
| — | **`util.js` sin cambios** (no se añade `otros`) |

## 5. Verificación

- Parser con el CSV real (Node): **78 sesiones, 1450 series, 26 coincidencias, 35 nuevos, 0 anomalías** ✅
- Smoke test: **22/22** (incluye: abrir modal, analizar CSV de prueba, importar, verificar sesiones en Historial, re-importar sin duplicar) ✅
- Test novato: **14/14** ✅
- `npm run build` OK · `oxlint` 0 errores ✅

## 6. Fuera de alcance

- No se tocan rutinas, records ni Progreso (se recalculan solos a partir de los entrenamientos).
- La distancia y las notas de Hevy no se importan (la app no las modela).
- No se modifica la semántica de series/volumen existente.
- No se añade el grupo `otros` (se adivina un grupo real siempre).