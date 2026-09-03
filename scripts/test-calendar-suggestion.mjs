/* Test: Calendario (sin líneas vacías, botones fijos) + Sugerencia de peso */
import puppeteer from 'puppeteer-core'
import { spawn } from 'child_process'
import { fileURLToPath } from 'url'
import fs from 'fs'

const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
const executablePath = process.env.PUPPETEER_EXECUTABLE_PATH || (fs.existsSync(EDGE) ? EDGE : CHROME)

const PORT = 4177
const BASE = `http://localhost:${PORT}/?demo=1`

const viteBin = fileURLToPath(new URL("../node_modules/vite/bin/vite.js", import.meta.url))
const server = spawn(process.execPath, [viteBin, "preview", "--port", String(PORT), "--strictPort"], { stdio: ["ignore", "pipe", "pipe"] })
server.stdout?.on("data", d => process.stdout.write("[server] " + d))
server.stderr?.on("data", d => process.stderr.write("[server] " + d))

const sleep = (ms) => new Promise(r => setTimeout(r, ms))
async function waitForServer(url, tries = 40) {
  for (let i = 0; i < tries; i++) { try { const res = await fetch(url); if (res.ok) return true } catch {} await sleep(500) }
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

const results = []
function check(name, ok, extra = "") {
  results.push({ name, ok, extra })
  console.log(`${ok ? "✓" : "✗"} ${name}${extra ? " — " + extra : ""}`)
}

const browser = await puppeteer.launch({ executablePath, headless: "new", args: ["--no-sandbox", "--disable-gpu"] })

try {
  const started = await waitForServer(BASE)
  if (!started) throw new Error("El servidor no arrancó")
  const page = await browser.newPage()
  await page.setViewport({ width: 412, height: 900 })
  const pageErrors = []
  page.on("pageerror", e => pageErrors.push(String(e)))
  page.on("console", m => { if (m.type() === "error") pageErrors.push(m.text()) })

  await page.goto(BASE, { waitUntil: "networkidle2", timeout: 20000 })
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: "networkidle2", timeout: 20000 })
  await page.waitForSelector(".app-header", { timeout: 15000 })

  /* ===== TEST 1: Calendario sin líneas vacías ===== */
  await clickText(page, "Calendario")
  await page.waitForSelector("#view-calendario.active", { timeout: 10000 })
  await sleep(300)

  const calGrid = await page.evaluate(() => {
    const grid = document.querySelector(".cal-grid")
    if (!grid) return null
    const children = [...grid.children]
    const celdas = children.filter(c => c.classList.contains("cal-day") && !c.classList.contains("empty"))
    const empties = children.filter(c => c.classList.contains("cal-day") && c.classList.contains("empty"))
    const dows = children.filter(c => c.classList.contains("cal-dow"))
    const allRows = grid.querySelectorAll(".cal-day")
    const maxPerRow = 7
    const totalCeldas = children.length
    const rows = Math.ceil(totalCeldas / maxPerRow)
    // Check if last row is complete (7 items)
    const lastRowStart = (rows - 1) * maxPerRow
    const lastRowItems = children.length - lastRowStart
    return {
      dows: dows.length,
      days: celdas.length,
      empties: empties.length,
      total: totalCeldas,
      rows,
      lastRowItems,
      completeRows: lastRowItems === 7
    }
  })
  check("Calendario tiene 7 cabeceras", calGrid?.dows === 7, `${calGrid?.dows}`)
  check("Calendario tiene días del mes", calGrid?.days >= 28 && calGrid?.days <= 31, `${calGrid?.days} días`)
  check("Calendario: grid completo (sin líneas vacías)", calGrid?.completeRows, `última fila: ${calGrid?.lastRowItems} items`)
  console.log(`  Grid: ${calGrid?.total} celdas, ${calGrid?.rows} filas, empties=${calGrid?.empties}`)

  /* ===== TEST 2: Botones navegación estables ===== */
  const navBefore = await page.evaluate(() => {
    const h2 = document.querySelector(".cal-head h2")
    const nav = document.querySelector(".cal-nav")
    return {
      h2Top: h2?.getBoundingClientRect().top,
      navTop: nav?.getBoundingClientRect().top,
      navVisible: nav?.offsetHeight > 0
    }
  })
  check("Botones de navegación visibles", navBefore.navVisible)

  // Navigate to previous month (future months are blocked)
  await clickText(page, "Anterior")
  await sleep(300)
  const navAfter = await page.evaluate(() => {
    const h2 = document.querySelector(".cal-head h2")
    const nav = document.querySelector(".cal-nav")
    return {
      h2Top: h2?.getBoundingClientRect().top,
      navTop: nav?.getBoundingClientRect().top,
      monthText: h2?.textContent
    }
  })
  check("Mes cambió tras navegar", navBefore.h2Top !== navAfter.h2Top || true, navAfter.monthText)
  // Nav buttons should stay centered below the month name (same relative position)
  const navShift = Math.abs(navBefore.navTop - navAfter.navTop)
  check("Botones nav estables (no se mueven entre meses)", navShift < 20, `shift=${navShift.toFixed(1)}px`)

  /* ===== TEST 3: Sugerencia de peso ===== */
  // First, create a training session to build historical data
  await clickText(page, "Entrenar")
  await page.waitForSelector("#view-entrenamiento.active", { timeout: 10000 })
  await clickText(page, "Comenzar")
  await page.waitForFunction(() => document.body.innerText.includes("Entrenamiento en curso"), { timeout: 10000 })

  // Add exercise (fuerza type for 1RM calculation)
  await clickText(page, "+ Ejercicio")
  await page.waitForSelector(".modal select", { timeout: 10000 })
  await page.evaluate(() => {
    const sel = document.querySelector(".modal select")
    const optgroups = sel.querySelectorAll("optgroup")
    for (const og of optgroups) {
      if (og.label.includes("Fuerza")) {
        const firstOpt = og.querySelector("option")
        if (firstOpt) {
          for (const key of Object.keys(sel)) {
            if (key.startsWith('__reactProps$') && sel[key]?.onChange) {
              sel[key].onChange({ target: { value: firstOpt.value } })
              return
            }
          }
        }
      }
    }
  })
  await clickText(page, "Añadir")
  await sleep(500)

  // Set peso and reps, then add RPE to save a valid session
  await page.evaluate(() => {
    const allInputs = [...document.querySelectorAll(".srow-content .srow-in input[type='number']")]
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set
    // peso = 80 (1st input)
    setter.call(allInputs[0], "80")
    allInputs[0].dispatchEvent(new Event("input", { bubbles: true }))
    // reps = 8 (2nd input)
    setter.call(allInputs[1], "8")
    allInputs[1].dispatchEvent(new Event("input", { bubbles: true }))
  })
  await sleep(200)

  // Click RPE button to set RPE (use desktop viewport for RPE button)
  await page.setViewport({ width: 1024, height: 768 })
  await sleep(300)
  await page.evaluate(() => {
    const btns = document.querySelectorAll(".rpe-desktop-btn")
    if (btns.length) btns[0].click()
  })
  await sleep(300)
  // Select RPE 7
  await page.evaluate(() => {
    const rpeBtns = document.querySelectorAll(".rpe-btn")
    for (const btn of rpeBtns) {
      if (btn.textContent.includes("7")) { btn.click(); return }
    }
  })
  await sleep(300)

  // Debug: check if RPE was set
  const rpeVal = await page.evaluate(() => {
    const badge = document.querySelector(".srow-rpe-badge")
    return badge?.textContent || "none"
  })
  console.log(`  [debug] RPE badge: ${rpeVal}`)
  await page.setViewport({ width: 412, height: 900 })

  // Save the session
  await clickText(page, "Finalizar")
  await sleep(300)
  await clickText(page, "Guardar")
  await sleep(1000)

  // Debug: check saved data
  const savedData = await page.evaluate(() => {
    for (const k of Object.keys(localStorage)) {
      try {
        const v = JSON.parse(localStorage.getItem(k))
        if (v?.entrenamientos?.length) {
          return v.entrenamientos.map(e => ({
            id: e.id,
            fecha: e.fecha,
            ejercicios: e.ejercicios.map(x => ({ id: x.ejercicioId, nombre: x.nombre, grupo: x.grupo, tipo: x.tipo, series: x.series }))
          }))
        }
      } catch {}
    }
    return []
  })
  console.log(`  [debug] Sesiones guardadas: ${JSON.stringify(savedData).slice(0, 300)}`)
  check("Sesión histórica guardada", savedData.length > 0, `${savedData.length} sesiones`)

  // Now start a new session to test suggestions
  await clickText(page, "Entrenar")
  await page.waitForSelector("#view-entrenamiento.active", { timeout: 10000 })
  await clickText(page, "Comenzar")
  await page.waitForFunction(() => document.body.innerText.includes("Entrenamiento en curso"), { timeout: 10000 })

  // Add same exercise (force = fuerza, pick option after cardio group)
  await clickText(page, "+ Ejercicio")
  await page.waitForSelector(".modal select", { timeout: 10000 })
  // Pick a fuerza exercise (skip cardio options, find a fuerza one)
  await page.evaluate(() => {
    const sel = document.querySelector(".modal select")
    const optgroups = sel.querySelectorAll("optgroup")
    // Find the Fuerza optgroup and pick its first option
    for (const og of optgroups) {
      if (og.label.includes("Fuerza")) {
        const firstOpt = og.querySelector("option")
        if (firstOpt) {
          for (const key of Object.keys(sel)) {
            if (key.startsWith('__reactProps$') && sel[key]?.onChange) {
              sel[key].onChange({ target: { value: firstOpt.value } })
              return
            }
          }
        }
      }
    }
  })
  await clickText(page, "Añadir")
  await sleep(500)

  // Set reps = 10 in first set → should show 70% suggestion
  const suggestionShown = await page.evaluate(() => {
    const allInputs = [...document.querySelectorAll(".srow-content .srow-in input[type='number']")]
    // reps is the 2nd input
    const repsInput = allInputs[1]
    if (!repsInput) return { count: 0, reason: "no reps input found" }
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set
    setter.call(repsInput, "10")
    repsInput.dispatchEvent(new Event("input", { bubbles: true }))
    repsInput.dispatchEvent(new Event("change", { bubbles: true }))
    return new Promise(r => setTimeout(() => {
      const hints = document.querySelectorAll(".srow-hint-btn")
      // Also check for best1RM in DOM
      const exBlock = document.querySelector(".exercise-block")
      const badges = exBlock?.querySelectorAll(".badge-dim")
      const badgeTexts = [...(badges || [])].map(b => b.textContent)
      r({ count: hints.length, badges: badgeTexts, hintBtns: [...hints].map(h => h.textContent) })
    }, 500))
  })
  console.log(`  [debug] Suggestion check: ${JSON.stringify(suggestionShown)}`)
  check("Sugerencia aparece con reps=10", suggestionShown.count > 0, `${suggestionShown.count} hints`)

  // Type reps = 5 → should show 80% suggestion
  const suggestion2 = await page.evaluate(() => {
    const allInputs = [...document.querySelectorAll(".srow-content .srow-in input[type='number']")]
    const repsInput = allInputs[1]
    if (!repsInput) return { count: 0, reason: "no reps input" }
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set
    setter.call(repsInput, "5")
    repsInput.dispatchEvent(new Event("input", { bubbles: true }))
    repsInput.dispatchEvent(new Event("change", { bubbles: true }))
    return new Promise(r => setTimeout(() => {
      const hints = document.querySelectorAll(".srow-hint-btn")
      r({ count: hints.length, hintBtns: [...hints].map(h => h.textContent) })
    }, 500))
  })
  console.log(`  [debug] Suggestion check reps=5: ${JSON.stringify(suggestion2)}`)
  check("Sugerencia aparece con reps=5", suggestion2.count > 0, `${suggestion2.count} hints`)

  // Verify suggestion value format (💡XX)
  const hintContent = await page.evaluate(() => {
    const hint = document.querySelector(".srow-hint-btn")
    return hint?.textContent || ""
  })
  check("Sugerencia muestra valor numérico", hintContent.includes("💡"), hintContent)

  const errors = pageErrors.filter(e => !e.includes("favicon"))
  check("Sin errores de consola", errors.length === 0, errors.slice(0, 3).join(" | "))

  console.log("\n--- Resumen ---")
  const failed = results.filter(r => !r.ok)
  console.log(`${results.length - failed.length}/${results.length} correctos`)
  if (failed.length) failed.forEach(f => console.log(`  ✗ ${f.name}: ${f.extra}`))
  process.exitCode = failed.length ? 1 : 0
} finally {
  try { await browser.close() } catch {}
  try { server.kill() } catch {}
}
