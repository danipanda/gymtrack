/* Test E2E: Rutina → Entreno
   Verifica que al crear una rutina y usarla en un entreno,
   los ejercicios se cargan correctamente. */
import puppeteer from 'puppeteer-core'
import { spawn } from 'child_process'
import { fileURLToPath } from 'url'

const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
const executablePath = process.env.PUPPETEER_EXECUTABLE_PATH || (await import('fs')).existsSync(EDGE) ? EDGE : CHROME

const PORT = 4174
const BASE = `http://localhost:${PORT}/?demo=1`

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
    } catch {}
    await sleep(500)
  }
  return false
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
    if (!el) return
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set
    setter.call(el, val)
    el.dispatchEvent(new Event("input", { bubbles: true }))
    el.dispatchEvent(new Event("blur", { bubbles: true }))
  }, selector, value, index)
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
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: "networkidle2", timeout: 20000 })
  await page.waitForSelector(".app-header", { timeout: 15000 })

  /* ===== PASO 1: Crear rutina con 2 ejercicios ===== */
  await clickText(page, "Rutinas")
  await page.waitForSelector("#view-rutinas.active", { timeout: 10000 })

  await clickText(page, "+ Nueva rutina")
  await page.waitForSelector(".modal", { timeout: 10000 })

  // Nombre de rutina
  await setReactInput(page, '.modal input[type="text"]', "Push Test", 0)

  // Añadir primer ejercicio (Press de banca)
  await setReactSelect(page, ".modal select", 1)
  await clickText(page, "+ Añadir")

  // Añadir segundo ejercicio (Press militar u otro)
  await setReactSelect(page, ".modal select", 2)
  await clickText(page, "+ Añadir")

  // Verificar que hay 2 items
  const numItemsRoutine = await page.evaluate(() => document.querySelectorAll("#rut-items > div").length)
  check("Rutina tiene 2 ejercicios", numItemsRoutine === 2, `${numItemsRoutine} items`)

  // Guardar rutina
  await clickText(page, "Guardar")
  await page.waitForFunction(() => document.body.innerText.includes("Rutina guardada"), { timeout: 10000 })
  await page.waitForSelector(".routine-item", { timeout: 10000 })
  check("Rutina guardada correctamente", true)

  // Verificar datos de la rutina en localStorage
  const rutinaData = await page.evaluate(() => {
    const cache = localStorage.getItem("gymtrack_cache_v1_demo-user")
    if (!cache) return null
    const data = JSON.parse(cache)
    return data.rutinas?.[0] || null
  })
  check("Rutina tiene items", rutinaData?.items?.length === 2, JSON.stringify(rutinaData?.items?.map(i => ({ ej: i.ejercicioId, series: i.series, reps: i.reps }))))
  check("Items tienen campo 'series'", rutinaData?.items?.every(i => typeof i.series === "number"), JSON.stringify(rutinaData?.items?.map(i => typeof i.series)))
  check("Items tienen campo 'reps'", rutinaData?.items?.every(i => typeof i.reps === "number"), JSON.stringify(rutinaData?.items?.map(i => typeof i.reps)))

  /* ===== PASO 2: Iniciar entreno con la rutina ===== */
  await clickText(page, "Entrenar")
  await page.waitForSelector("#view-entrenamiento.active", { timeout: 10000 })

  // Verificar las opciones del select de rutinas
  const selectInfo = await page.evaluate(() => {
    const sel = document.querySelector("select")
    if (!sel) return { found: false }
    return {
      found: true,
      options: [...sel.options].map(o => ({ value: o.value, text: o.textContent })),
      value: sel.value
    }
  })
  console.log("Select de rutinas:", JSON.stringify(selectInfo))

  // Seleccionar la rutina en el desplegable
  await setReactSelect(page, 'select', 1)

  // Verificar que el valor se actualizó
  const selectAfter = await page.evaluate(() => {
    const sel = document.querySelector("select")
    return sel?.value
  })
  console.log("Valor del select tras setReactSelect:", selectAfter)

  // Clic en Comenzar
  await clickText(page, "Comenzar")
  await page.waitForFunction(() => document.body.innerText.includes("Entrenamiento en curso"), { timeout: 10000 })
  check("Sesión iniciada con rutina", true)

  // Verificar que los ejercicios se cargaron
  const numExercises = await page.evaluate(() => document.querySelectorAll(".exercise-block").length)
  check("Sesión tiene 2 ejercicios", numExercises === 2, `${numExercises} ejercicios`)

  // Verificar que cada ejercicio tiene series
  const exerciseDetails = await page.evaluate(() => {
    const blocks = document.querySelectorAll(".exercise-block")
    return [...blocks].map(b => {
      const name = b.querySelector("h4")?.textContent || ""
      const series = b.querySelectorAll(".srow").length
      return { name: name.trim(), series }
    })
  })
  check("Primer ejercicio tiene series", exerciseDetails[0]?.series > 0, JSON.stringify(exerciseDetails[0]))
  check("Segundo ejercicio tiene series", exerciseDetails[1]?.series > 0, JSON.stringify(exerciseDetails[1]))

  // Verificar que los nombres de ejercicios aparecen en los bloques
  const nombre1 = exerciseDetails[0]?.name || ""
  const nombre2 = exerciseDetails[1]?.name || ""
  check("Nombre ejercicio 1 visible", nombre1.includes("Baile"), nombre1)
  check("Nombre ejercicio 2 visible", nombre2.includes("Boxeo"), nombre2)

  // Screenshot para diagnóstico
  await page.screenshot({ path: "test-rutina-entreno.png", fullPage: true })

  const errors = pageErrors.filter(e => !e.includes("favicon"))
  check("Sin errores de consola", errors.length === 0, errors.slice(0, 3).join(" | "))

  console.log("\n--- Resumen ---")
  const failed = results.filter(r => !r.ok)
  console.log(`${results.length - failed.length}/${results.length} correctos`)
  if (failed.length) {
    console.log("FALLIDOS:")
    failed.forEach(f => console.log(`  ✗ ${f.name}: ${f.extra}`))
  }
  process.exitCode = failed.length ? 1 : 0
} finally {
  try { await browser.close() } catch {}
  try { server.kill() } catch {}
}
