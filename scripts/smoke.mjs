/* Prueba de humo (smoke test) en modo demo — GymTrack
   Uso:  node scripts/smoke.mjs
   Requiere: Chrome o Edge instalado y `npm run build` previo. */
import puppeteer from 'puppeteer-core'
import { spawn } from 'child_process'
import { fileURLToPath } from 'url'

const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
const executablePath = process.env.PUPPETEER_EXECUTABLE_PATH || (await import('fs')).existsSync(EDGE) ? EDGE : CHROME

const PORT = 4173
const BASE = `http://localhost:${PORT}/?demo=1`
const HEVY_CSV = fileURLToPath(new URL("../hevy-prueba.csv", import.meta.url))

const viteBin = fileURLToPath(new URL("../node_modules/vite/bin/vite.js", import.meta.url))
const server = spawn(process.execPath, [viteBin, "preview", "--port", String(PORT), "--strictPort"], {
  stdio: ["ignore", "pipe", "pipe"]
})
server.stdout?.on("data", d => process.stdout.write("[server] " + d))
server.stderr?.on("data", d => process.stderr.write("[server] " + d))

const sleep = (ms) => new Promise(r => setTimeout(r, ms))

async function waitForServer(url, tries = 40) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url)
      if (res.ok) return true
    } catch { /* aún arrancando */ }
    await sleep(500)
  }
  return false
}

async function setReactSelect(page, selector, optionIndex = 1) {
  await page.waitForSelector(selector)
  await page.evaluate((sel, idx) => {
    const el = document.querySelector(sel)
    if (!el || el.options.length <= idx) return
    const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, "value").set
    setter.call(el, el.options[idx].value)
    el.dispatchEvent(new Event("change", { bubbles: true }))
    el.dispatchEvent(new Event("input", { bubbles: true }))
  }, selector, optionIndex)
}

async function clickText(page, text) {
  const clicked = await page.evaluate((t) => {
    const btns = [...document.querySelectorAll("button")]
    const btn = btns.find(b => b.textContent.trim().includes(t))
    if (btn) { btn.click(); return true }
    return false
  }, text)
  if (!clicked) throw new Error(`Botón no encontrado: ${text}`)
}

async function setReactInput(page, selector, value, index = 0) {
  await page.waitForSelector(selector)
  await page.evaluate((sel, val, idx) => {
    const el = document.querySelectorAll(sel)[idx]
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set
    setter.call(el, val)
    el.dispatchEvent(new Event("input", { bubbles: true }))
    el.dispatchEvent(new Event("blur", { bubbles: true }))
  }, selector, value, index)
}

/* Escribe en el input de texto del ÚLTIMO modal abierto (p. ej. el de editar) */
async function setLastModalInput(page, value) {
  await page.evaluate((val) => {
    const modals = document.querySelectorAll(".modal")
    const last = modals[modals.length - 1]
    const el = last.querySelector('input[type="text"]')
    if (!el) return
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set
    setter.call(el, val)
    el.dispatchEvent(new Event("input", { bubbles: true }))
    el.dispatchEvent(new Event("blur", { bubbles: true }))
  }, value)
}

const results = []
function check(name, ok, extra = "") {
  results.push({ name, ok, extra })
  console.log(`${ok ? "✓" : "✗"} ${name}${extra ? " — " + extra : ""}`)
}

const browser = await puppeteer.launch({
  executablePath,
  headless: "new",
  args: ["--no-sandbox", "--disable-gpu"]
})

try {
  const started = await waitForServer(BASE)
  if (!started) throw new Error("El servidor de preview no arrancó")

  const page = await browser.newPage()
  await page.setViewport({ width: 412, height: 900, isMobile: true, hasTouch: true })
  const pageErrors = []
  page.on("pageerror", e => pageErrors.push(String(e)))
  page.on("console", m => { if (m.type() === "error") pageErrors.push(m.text()) })

  await page.goto(BASE, { waitUntil: "networkidle2", timeout: 20000 })
  // Empieza con datos limpios (modo demo): determinista entre ejecuciones
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: "networkidle2", timeout: 20000 })
  try {
    await page.waitForSelector(".app-header", { timeout: 15000 })
  } catch (err) {
    console.log("DIAGNÓSTICO (no apareció .app-header):")
    console.log("URL:", page.url())
    console.log("Errores de consola:", pageErrors.join(" | "))
    const txt = await page.evaluate(() => document.body.innerText.slice(0, 500)).catch(() => "n/a")
    console.log("Contenido body:", txt)
    await page.screenshot({ path: "smoke-error.png" })
    throw err
  }

  check("Modo demo activo (banner)", await page.$(".demo-banner") !== null)
  check("Vista calendario renderizada", await page.$("#view-calendario.active") !== null)
  check("Logo GymTrack visible", await page.$eval(".app-header h1", el => el.textContent) === "GymTrack")
  await page.screenshot({ path: "smoke-1-calendario.png", fullPage: false })

  /* --- Entrenar: iniciar sesión, añadir ejercicio, guardar --- */
  await clickText(page, "Entrenar")
  await page.waitForSelector("#view-entrenamiento.active", { timeout: 10000 })
  check("Vista Entrenar activa", true)

  await clickText(page, "Comenzar")
  await page.waitForFunction(() => document.body.innerText.includes("Entrenamiento en curso"), { timeout: 10000 })
  check("Sesión iniciada", true)

  await clickText(page, "+ Ejercicio")
  await page.waitForSelector(".modal", { timeout: 10000 })
  // crea un ejercicio nuevo (más fiable que tocar el <select> controlado)
  await setReactInput(page, '.modal input[placeholder="Nombre del ejercicio"]', "Press banca demo", 0)
  await clickText(page, "Añadir")
  await page.waitForSelector(".exercise-block", { timeout: 10000 })
  check("Ejercicio añadido a la sesión", true)

  // rellena la primera serie (peso con decimal es-ES 52,5 -> 52.5)
  await setReactInput(page, '.srow-in input[type="number"]', "52.5", 0)
  await setReactInput(page, '.srow-in input[type="number"]', "5", 1)
  const valPeso = await page.evaluate(() => document.querySelector('.srow-in input[type="number"]')?.value)
  const valReps = await page.evaluate(() => document.querySelectorAll('.srow-in input[type="number"]')[1]?.value)
  console.log(`Valores tras escribir -> peso="${valPeso}" reps="${valReps}"`)
  try {
    await page.waitForFunction(() => document.body.innerText.includes("Mejor 1RM sesión"), { timeout: 10000 })
  } catch (err) {
    console.log("DIAGNÓSTICO (no apareció 'Mejor 1RM sesión'):")
    console.log("Errores de consola:", pageErrors.join(" | "))
    const txt = await page.evaluate(() => document.body.innerText.slice(0, 600)).catch(() => "n/a")
    console.log("Contenido body:", txt)
    await page.screenshot({ path: "smoke-error.png" })
    throw err
  }
  await page.screenshot({ path: "smoke-2-sesion.png" })

  await clickText(page, "Finalizar y guardar")
  await page.waitForFunction(() => document.body.innerText.includes("Guardar sin foto"), { timeout: 10000 })
  await clickText(page, "Guardar sin foto")
  try {
    await page.waitForFunction(() => document.body.innerText.includes("Entrenamiento guardado"), { timeout: 15000 })
  } catch (err) {
    console.log("DIAGNÓSTICO (no apareció toast 'Entrenamiento guardado'):")
    console.log("Errores de consola:", pageErrors.join(" | "))
    const txt = await page.evaluate(() => document.body.innerText.slice(0, 800)).catch(() => "n/a")
    console.log("Contenido body:", txt)
    await page.screenshot({ path: "smoke-error.png" })
    throw err
  }
  check("Entrenamiento guardado (toast)", true)
  // cierra el modal de récords si aparece
  if (await page.evaluate(() => document.body.innerText.includes("Genial"))) {
    await clickText(page, "Genial")
    await page.waitForFunction(() => !document.body.innerText.includes("Genial"), { timeout: 10000 })
  }
  await page.screenshot({ path: "smoke-3-guardado.png" })

  /* --- Historial: debe aparecer la sesión --- */
  await clickText(page, "Historial")
  await page.waitForSelector("#view-historial.active", { timeout: 10000 })
  await page.waitForSelector(".history-item", { timeout: 10000 })
  check("Sesión visible en Historial", true)

  /* --- Progreso: gráfica y récords --- */
  await clickText(page, "Progreso")
  await page.waitForSelector("#view-progreso.active", { timeout: 10000 })
  await page.waitForSelector("#view-progreso svg", { timeout: 10000 })
  check("Gráfica de progreso renderizada", true)

  /* --- Rutinas: crear una --- */
  await clickText(page, "Rutinas")
  await page.waitForSelector("#view-rutinas.active", { timeout: 10000 })
  await clickText(page, "+ Nueva rutina")
  await page.waitForSelector(".modal input[type=text]", { timeout: 10000 })
  await setReactInput(page, '.modal input[type="text"]', "Push", 0)
  await setReactSelect(page, ".modal select", 1)
  await clickText(page, "+ Añadir")
  await clickText(page, "Guardar")
  try {
    await page.waitForFunction(() => document.body.innerText.includes("Rutina guardada"), { timeout: 10000 })
  } catch (err) {
    console.log("DIAGNÓSTICO (no se guardó la rutina):")
    console.log("Errores de consola:", pageErrors.join(" | "))
    const txt = await page.evaluate(() => document.body.innerText.slice(0, 600)).catch(() => "n/a")
    console.log("Contenido body:", txt)
    await page.screenshot({ path: "smoke-error.png" })
    throw err
  }
  await page.waitForSelector(".routine-item", { timeout: 10000 })
  check("Rutina creada", true)

  /* --- Importar desde Hevy: abrir modal, subir CSV, analizar e importar --- */
  await clickText(page, "Historial")
  await page.waitForSelector("#view-historial.active", { timeout: 10000 })
  await clickText(page, "Importar desde Hevy")
  await page.waitForFunction(() => document.body.innerText.includes("Importar desde Hevy"), { timeout: 10000 })
  // subir el CSV de prueba vía el input file
  const fileInput = await page.$('.modal input[type="file"]')
  await fileInput.uploadFile(HEVY_CSV)
  await clickText(page, "Analizar archivo")
  await page.waitForFunction(() => document.body.innerText.includes("se añadirán como nuevos"), { timeout: 10000 })
  const resumenHevy = await page.evaluate(() => {
    const m = document.body.innerText.match(/(\d+) sesiones · (\d+) series/)
    return m ? `${m[1]} sesiones · ${m[2]} series` : ""
  })
  check("CSV de Hevy analizado", resumenHevy.includes("2 sesiones"), resumenHevy)
  await clickText(page, "Importar todo")
  try {
    await page.waitForFunction(() => document.body.innerText.includes("entrenamientos de Hevy"), { timeout: 15000 })
  } catch (err) {
    console.log("DIAGNÓSTICO (no se importó Hevy):")
    console.log("Errores de consola:", pageErrors.join(" | "))
    const txt = await page.evaluate(() => document.body.innerText.slice(0, 800)).catch(() => "n/a")
    console.log("Contenido body:", txt)
    await page.screenshot({ path: "smoke-error.png" })
    throw err
  }
  check("Entrenamientos de Hevy importados (toast)", true)
  await page.waitForFunction(() => document.body.innerText.includes("Prueba Hevy"), { timeout: 10000 })
  const numItems = await page.evaluate(() => document.querySelectorAll(".history-item").length)
  check("Sesiones de Hevy visibles en Historial", numItems >= 3, `${numItems} ítems`)

  // Re-importar el mismo CSV: no debe duplicar sesiones
  await clickText(page, "Importar desde Hevy")
  await page.waitForFunction(() => document.body.innerText.includes("Importar desde Hevy"), { timeout: 10000 })
  const fileInput2 = await page.$('.modal input[type="file"]')
  await fileInput2.uploadFile(HEVY_CSV)
  await clickText(page, "Analizar archivo")
  await page.waitForFunction(() => document.body.innerText.includes("se añadirán como nuevos"), { timeout: 10000 })
  await clickText(page, "Importar todo")
  await page.waitForFunction(() => document.body.innerText.includes("entrenamientos de Hevy"), { timeout: 15000 })
  await page.waitForFunction(() => document.body.innerText.includes("Prueba Hevy"), { timeout: 10000 })
  const numItems2 = await page.evaluate(() => document.querySelectorAll(".history-item").length)
  check("Re-importar no duplica sesiones", numItems2 === numItems, `${numItems2} ítems`)

  /* --- Catálogo: buscar, filtrar, editar, fusionar, ver uso --- */
  await clickText(page, "Rutinas")
  await page.waitForSelector("#view-rutinas.active", { timeout: 10000 })
  await clickText(page, "Gestionar catálogo")
  await page.waitForSelector(".modal", { timeout: 10000 })
  await page.waitForFunction(() => document.body.innerText.includes("Catálogo de ejercicios"), { timeout: 10000 })
  check("Catálogo abierto", true)

  // Buscar el ejercicio creado en la sesión ("Press banca demo")
  await setReactInput(page, '.modal input[placeholder="🔍 Buscar ejercicio…"]', "Press banca demo")
  await page.waitForFunction(() => document.querySelectorAll(".modal .record-row").length === 1, { timeout: 10000 })
  check("Búsqueda filtra a 1 resultado", true)

  // El ejercicio creado en la sesión se ve como "1 sesión(es)"
  const usoTexto = await page.evaluate(() => {
    const rows = [...document.querySelectorAll(".modal .record-row")]
    const row = rows.find(r => r.textContent.includes("Press banca demo"))
    return row?.querySelector(".catalog-uso")?.textContent || ""
  })
  check("Uso del ejercicio = 1 sesión", usoTexto.includes("1 sesión"), usoTexto)

  // Editar: renombrar el ejercicio
  await page.evaluate(() => {
    const rows = [...document.querySelectorAll(".modal .record-row")]
    const row = rows.find(r => r.textContent.includes("Press banca demo"))
    const btn = [...row.querySelectorAll("button")].find(b => b.textContent.includes("Editar"))
    btn?.click()
  })
  await page.waitForFunction(() => document.body.innerText.includes("Editar ejercicio"), { timeout: 10000 })
  await setLastModalInput(page, "Press banca demo editado")
  await clickText(page, "Guardar")
  await page.waitForFunction(() => document.body.innerText.includes("Press banca demo editado"), { timeout: 10000 })
  check("Ejercicio editado (renombrado)", true)

  // Fusionar "Press banca demo editado" en "Press de banca"
  await page.evaluate(() => {
    const rows = [...document.querySelectorAll(".modal .record-row")]
    const row = rows.find(r => r.textContent.includes("Press banca demo editado"))
    const btn = [...row.querySelectorAll("button")].find(b => b.textContent.includes("Fusionar"))
    btn?.click()
  })
  await page.waitForFunction(() => document.body.innerText.includes("Fusionar ejercicio"), { timeout: 10000 })
  await setReactInput(page, '.modal input[placeholder="🔍 Buscar destino…"]', "Press de banca")
  await page.waitForFunction(() => {
    const modals = document.querySelectorAll(".modal")
    const last = modals[modals.length - 1]
    return last.querySelectorAll(".record-row").length > 0
  }, { timeout: 10000 })
  await page.evaluate(() => {
    const modals = document.querySelectorAll(".modal")
    const last = modals[modals.length - 1]
    const rows = [...last.querySelectorAll(".record-row")]
    const row = rows.find(r => r.textContent.includes("Press de banca"))
    row?.click()
  })
  await page.waitForFunction(() => {
    const btns = [...document.querySelectorAll("button")]
    return btns.some(b => b.textContent.includes("Fusionar en") && !b.disabled)
  }, { timeout: 10000 })
  const fusionBtn = await page.evaluate(() => {
    const btns = [...document.querySelectorAll("button")]
    const b = btns.find(x => x.textContent.includes("Fusionar en"))
    return b?.textContent || ""
  })
  check("Destino de fusión seleccionado", fusionBtn.includes("Press de banca"), fusionBtn)
  await clickText(page, "Fusionar en")
  await page.waitForFunction(() => !document.body.innerText.includes("Press banca demo editado"), { timeout: 10000 })
  check("Ejercicio fusionado y eliminado del catálogo", true)
  await clickText(page, "Cerrar")
  await page.waitForFunction(() => !document.body.innerText.includes("Catálogo de ejercicios"), { timeout: 10000 })
  check("Catálogo cerrado", true)

  const errors = pageErrors.filter(e => !e.includes("favicon"))
  check("Sin errores de consola", errors.length === 0, errors.slice(0, 3).join(" | "))

  console.log("\n--- Resumen ---")
  const failed = results.filter(r => !r.ok)
  console.log(`${results.length - failed.length}/${results.length} correctos`)
  process.exitCode = failed.length ? 1 : 0
} finally {
  try { await browser.close() } catch {}
  try { server.kill() } catch {}
}
