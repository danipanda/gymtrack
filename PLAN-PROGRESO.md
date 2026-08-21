# Plan — 3 mejoras de Progreso y comparativa mensual

> Informe para revisión. **IMPLEMENTADO Y VERIFICADO (16/8/2026).**

## Feature 1 — Mes anterior en el heptágono de volumen

**Objetivo**: en el heptágono de "Volumen por parte corporal" (Calendario) se dibuja, **debajo** del polígono del mes actual, un segundo polígono con los valores del mes anterior en **gris con ~30% de alpha**.

### Cómo se hace
- `src/components/charts/Heptagon.jsx` recibe hoy `total` (volumen del mes actual). Se le pasa además `prev` (volumen del mes anterior) como prop opcional.
- Se calculan los ratios del mes anterior con **la misma escala** que el mes actual (`ratioDe`), de modo que si el mes anterior fue menor, su punto cae "más adentro" (visualmente debajo).
- Se dibuja un `<polygon>` extra, **antes** del actual, con `fill="rgba(148,163,184,0.30)"` (gris `slate-400` al 30%) y `stroke` gris tenue, sin puntos ni etiquetas.
- Si no hay mes anterior (primer mes con datos) o el anterior es todo 0, no se dibuja.

### Ficheros
| Archivo | Cambio |
|---|---|
| `src/views/Calendario.jsx` | `Partes`: calcular `prev = volumenPartesMes(data.entrenamientos, prevMonthKey(mk))` y pasarlo a `<Heptagon total={total} prev={prev} />` |
| `src/components/charts/Heptagon.jsx` | Prop `prev`; dibujar polígono gris de referencia antes del actual |

### Notas
- Se reutiliza `volumenPartesMes` y `prevMonthKey` (ya importados en Calendario).
- El cardio también tendrá su punto gris del mes anterior (mismo `CAP_CARDIO_MIN`).
- La leyenda de pie de gráfico se actualiza: "Gris = mes anterior".

---

## Feature 2 — Año en las fechas del eje X (Progreso)

**Objetivo**: las etiquetas del eje X del gráfico de línea (hoy `dd/mm`) pasan a `dd/mm/yy`. Solo el eje; los tooltips se quedan como están (`formatFecha`).

### Cambio
- `src/components/charts/LineChart.jsx`, línea de etiquetas (L47):
  ```js
  // antes
  <text …>{p.fecha.slice(8)}/{p.fecha.slice(5, 7)}</text>
  // después → dd/mm/yy
  <text …>{p.fecha.slice(8)}/{p.fecha.slice(5, 7)}/{p.fecha.slice(2, 4)}</text>
  ```
- Se mantiene el muestreo (n≤8 todas; si no, espaciadas) — sin cambios.

### Notas
- Solo toca el eje X de `LineChart` (única gráfica de Progreso). No afecta a Calendario/Historial.

---

## Feature 3 — Orden por frecuencia + marcador 🔥 en Progreso

**Objetivo**:
1. El `<select>` de ejercicio en Progreso se ordena de **mayor a menor nº de sesiones** en las que aparece el ejercicio.
2. Los ejercicios que aparecen en **≥ 10 sesiones** se marcan con un **🔥** junto al nombre (en el selector y en el título del gráfico), igual que el ⏱ de cardio.

### Cómo se hace
- `src/lib/store.js`: `ejerciciosConDatos` pasa a devolver también `sesiones` (nº de entrenamientos en los que aparece) y a ordenar por `sesiones` desc (desempate alfabético). Para no romper el resto de usos (Calendario `AddExerciseModal`, Historial…), se devuelve `{ key, nombre, tipo, sesiones }` y el orden cambia a frecuencia.
  - Alternativa más segura: mantener `ejerciciosConDatos` igual (orden alfabético) y crear `ejerciciosConFrecuencia(entrenamientos)` para Progreso. **Se elige esta** para no alterar el comportamiento de los otros sitios que lo usan.
- `src/views/Progreso.jsx`:
  - Usa `ejerciciosConFrecuencia` para el `conDatos`.
  - En el `<option>`: `{escapeHtml(e.nombre)}{e.sesiones >= 10 ? " 🔥" : ""}{esCardio(e.tipo) ? " ⏱" : ""}`.
  - En el título de la card del gráfico: añadir `🔥` si `ejActual.sesiones >= 10`.
  - Umbral `FRECUENTE = 10` como constante.

### Ficheros
| Archivo | Cambio |
|---|---|
| `src/lib/store.js` | Nueva función `ejerciciosConFrecuencia(entrenamientos)` (cuenta sesiones, ordena desc por sesiones) |
| `src/views/Progreso.jsx` | Usarla; añadir 🔥 en `<option>` y título |

### Notas
- `ejerciciosConDatos` original queda intacto para los demás usos.
- El 🔥 no reemplaza al ⏱ de cardio: pueden mostrarse juntos (ejercicio frecuente y cardio → `Press 🔥 ⏱`).

---

## Verificación
- `npm run build` OK.
- Smoke test: **22/22 correctos**.
- Test novato: **14/14 correctos**.
- `oxlint src`: 0 errores (7 warnings preexistentes, no de este cambio).
- Verificación visual con Puppeteer + CSV de 2 meses (agosto actual + julio anterior):
  - Heptágono dibuja el polígono gris punteado del mes anterior. ✅
  - Selector de Progreso ordena por frecuencia; "Press de banca" (12 sesiones) primero con 🔥; cardio conserva ⏱. ✅
  - Eje X del gráfico muestra fechas `dd/mm/yy`. ✅
  - Sin errores de consola. ✅
- Screenshots: `C:\Users\Panda\AppData\Local\Temp\opencode\heptagon-prev.png`, `progreso-frecuente.png`, `progreso-ejex.png`.

## Fuera de alcance
- No cambia el formato de fecha en Calendario/Historial/Rutinas.
- No cambia `ejerciciosConDatos` ni su orden en otros sitios.
- No se altera la escala ni el máximo del heptágono (solo se añade la capa gris).
