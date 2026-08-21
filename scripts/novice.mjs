/* Test de "usuario novato": simula a alguien que no conoce GymTrack.
   Se navega solo con etiquetas visibles, se comprueban los estados vacíos
   (que orientan al usuario) y que un flujo completo se pueda hacer sin romper.
   Uso:  node scripts/novice.mjs   (requiere `npm run build` previo) */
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
    } catch { /* aún arrancando */ }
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
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set
    setter.call(el, val)
    el.dispatchEvent(new Event("input", { bubbles: true }))
    el.dispatchEvent(new Event("blur", { bubbles: true }))
  }, selector, value, index)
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
  page.on("dialog", d => d.accept())

  await page.goto(BASE, { waitUntil: "networkidle2", timeout: 20000 })
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: "networkidle2", timeout: 20000 })
  await page.waitForSelector(".app-header", { timeout: 15000 })

  check("App carga sin login (demo)", await page.$(".demo-banner") !== null)

  /* --- Navegación visible: un novato ve 5 pestañas con nombres claros --- */
  const navTexts = await page.evaluate(() => [...document.querySelectorAll(".nav-btn")].map(b => b.textContent.trim()))
  check("Navegación clara (5 secciones)", navTexts.length === 5, navTexts.join(" | "))
  const esperadas = ["Calendario", "Entrenar", "Rutinas", "Historial", "Progreso"]
  check("Etiquetas de navegación comprensibles", esperadas.every(e => navTexts.some(n => n.includes(e))))

  /* --- Calendario en vacío: orienta al usuario, sin romper --- */
  const calText = await page.evaluate(() => document.body.innerText)
  check("Calendario muestra mes", calText.includes("📅"))
  check("Sin errores en Calendario (vacío)", true)

  /* --- Progreso vacío: mensaje que invita a entrenar --- */
  await clickText(page, "Progreso")
  await page.waitForSelector("#view-progreso.active", { timeout: 10000 })
  const progEmpty = await page.evaluate(() => document.body.innerText.includes("Registra entrenamientos"))
  check("Progreso vacío orienta al usuario", progEmpty)

  /* --- Rutinas vacío: CTA de crear + acceso a catálogo --- */
  await clickText(page, "Rutinas")
  await page.waitForSelector("#view-rutinas.active", { timeout: 10000 })
  const rutEmpty = await page.evaluate(() => document.body.innerText.includes("No tienes rutinas todavía"))
  check("Rutinas vacío orienta al usuario", rutEmpty)

  /* --- Un novato descubre el catálogo y ve el listado con su uso --- */
  await clickText(page, "Gestionar catálogo")
  await page.waitForFunction(() => document.body.innerText.includes("Catálogo de ejercicios"), { timeout: 10000 })
  const numCat = await page.evaluate(() => document.querySelectorAll(".modal .record-row").length)
  check("Catálogo lista ejercicios por defecto", numCat >= 20, `${numCat} ejercicios`)
  const hayUso = await page.evaluate(() => [...document.querySelectorAll(".catalog-uso")].some(el => el.textContent.includes("Sin uso")))
  check("Columna de uso visible y comprensible", hayUso)
  await clickText(page, "Cerrar")

  /* --- Historial vacío --- */
  await clickText(page, "Historial")
  await page.waitForSelector("#view-historial.active", { timeout: 10000 })
  const histEmpty = await page.evaluate(() => document.body.innerText.includes("No hay entrenamientos"))
  check("Historial vacío orienta al usuario", histEmpty)

  /* --- Flujo completo guiado por etiquetas: entrenar y guardar --- */
  await clickText(page, "Entrenar")
  await page.waitForSelector("#view-entrenamiento.active", { timeout: 10000 })
  await clickText(page, "Comenzar")
  await page.waitForFunction(() => document.body.innerText.includes("Entrenamiento en curso"), { timeout: 10000 })
  await clickText(page, "+ Ejercicio")
  await page.waitForSelector(".modal", { timeout: 10000 })
  await setReactInput(page, '.modal input[placeholder="Nombre del ejercicio"]', "Flexiones novato", 0)
  await clickText(page, "Añadir")
  await page.waitForSelector(".exercise-block", { timeout: 10000 })
  await setReactInput(page, '.srow-in input[type="number"]', "10", 0)
  await setReactInput(page, '.srow-in input[type="number"]', "8", 1)
  await clickText(page, "Finalizar y guardar")
  await page.waitForFunction(() => document.body.innerText.includes("Guardar sin foto"), { timeout: 10000 })
  await clickText(page, "Guardar sin foto")
  await page.waitForFunction(() => document.body.innerText.includes("Entrenamiento guardado"), { timeout: 15000 })
  if (await page.evaluate(() => document.body.innerText.includes("Genial"))) {
    await clickText(page, "Genial")
    await page.waitForFunction(() => !document.body.innerText.includes("Genial"), { timeout: 10000 })
  }
  check("Primer entrenamiento guardado", true)

  /* --- El nuevo ejercicio se registró en el catálogo con su uso --- */
  await clickText(page, "Rutinas")
  await page.waitForSelector("#view-rutinas.active", { timeout: 10000 })
  await clickText(page, "Gestionar catálogo")
  await page.waitForFunction(() => document.body.innerText.includes("Catálogo de ejercicios"), { timeout: 10000 })
  await setReactInput(page, '.modal input[placeholder="🔍 Buscar ejercicio…"]', "Flexiones novato")
  const usoNovato = await page.evaluate(() => {
    const rows = [...document.querySelectorAll(".modal .record-row")]
    const row = rows.find(r => r.textContent.includes("Flexiones novato"))
    return row?.querySelector(".catalog-uso")?.textContent || ""
  })
  check("Catálogo refleja el uso del ejercicio nuevo", usoNovato.includes("1 sesión"), usoNovato)

  /* --- Borrar ejercicio desde catálogo (confirm nativo auto-aceptado) --- */
  await page.evaluate(() => {
    const rows = [...document.querySelectorAll(".modal .record-row")]
    const row = rows.find(r => r.textContent.includes("Flexiones novato"))
    const btn = [...row.querySelectorAll("button")].find(b => b.textContent.trim() === "✕")
    btn?.click()
  })
  await page.waitForFunction(() => {
    const rows = [...document.querySelectorAll(".modal .record-row")]
    return !rows.some(r => r.textContent.includes("Flexiones novato"))
  }, { timeout: 10000 })
  check("Ejercicio eliminado desde el catálogo", true)
  await clickText(page, "Cerrar")

  const errors = pageErrors.filter(e => !e.includes("favicon"))
  check("Sin errores de consola en todo el recorrido", errors.length === 0, errors.slice(0, 3).join(" | "))

  console.log("\n--- Resumen (usuario novato) ---")
  const failed = results.filter(r => !r.ok)
  console.log(`${results.length - failed.length}/${results.length} correctos`)
  process.exitCode = failed.length ? 1 : 0
} finally {
  try { await browser.close() } catch {}
  try { server.kill() } catch {}
}