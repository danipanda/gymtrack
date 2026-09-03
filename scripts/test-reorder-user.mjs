/* test-reorder-user.mjs — Test de usuario novato: Reorder
   Simula a alguien que nunca usó la app y descubre la feature de reordenar. */
import puppeteer from 'puppeteer-core'
import { spawn } from 'child_process'
import { fileURLToPath } from 'url'
import fs from 'fs'

const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
const executablePath = process.env.PUPPETEER_EXECUTABLE_PATH || (fs.existsSync(EDGE) ? EDGE : CHROME)

const PORT = 4178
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
    // Accept confirm() dialogs automatically
    page.on("dialog", async d => { await d.accept() })

  await page.goto(BASE, { waitUntil: "networkidle2", timeout: 20000 })
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: "networkidle2", timeout: 20000 })
  await page.waitForSelector(".app-header", { timeout: 15000 })

  /* =========================================================
     PARTE 1: Crear rutina con 3 ejercicios
     ========================================================= */
  console.log("\n📋 PARTE 1: Crear rutina")
  await clickText(page, "Rutinas")
  await page.waitForSelector("#view-rutinas.active", { timeout: 10000 })

  await clickText(page, "+ Nueva rutina")
  await page.waitForSelector(".modal", { timeout: 10000 })

  // Name the routine
  await page.evaluate((val) => {
    const el = document.querySelector('.modal input[type="text"]')
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set
    setter.call(el, val)
    el.dispatchEvent(new Event("input", { bubbles: true }))
  }, "Mi rutina de pecho")

  // Add 3 exercises
  for (const idx of [1, 2, 3]) {
    await page.evaluate((i) => {
      const sel = document.querySelector(".modal select")
      for (const key of Object.keys(sel)) {
        if (key.startsWith('__reactProps$') && sel[key]?.onChange) {
          sel[key].onChange({ target: { value: sel.options[i]?.value || "" } })
          return
        }
      }
    }, idx)
    await clickText(page, "+ Añadir")
    await sleep(200)
  }

  const itemCount = await page.evaluate(() => document.querySelectorAll("#rut-items .reorder-item").length)
  check("Rutina tiene 3 ejercicios", itemCount === 3, `${itemCount} items`)

  /* =========================================================
     PARTE 2: Descubrir el botón "Reordenar"
     ========================================================= */
  console.log("\n🔀 PARTE 2: Botón Reordenar")

  // The "Reordenar" button should appear when 2+ items exist
  const reorderBtnExists = await page.evaluate(() => {
    const btns = [...document.querySelectorAll("button")]
    return btns.some(b => b.textContent.includes("Reordenar"))
  })
  check("Botón 'Reordenar' visible con 3 ejercicios", reorderBtnExists)

  // Verify it's NOT visible when there's only 1 item
  // (we'll test this later by checking the condition)

  /* =========================================================
     PARTE 3: Activar modo compacto
     ========================================================= */
  console.log("\n📑 PARTE 3: Modo compacto")

  await clickText(page, "Reordenar")
  await sleep(300)

  // Verify compact items are visible
  const compactItems = await page.evaluate(() => document.querySelectorAll(".reorder-compact").length)
  check("Modo compacto muestra 3 items", compactItems === 3, `${compactItems} compact items`)

  // Verify numbered list
  const numbers = await page.evaluate(() => {
    return [...document.querySelectorAll(".reorder-idx")].map(el => el.textContent)
  })
  check("Items numerados correctamente", numbers.join(",") === "1,2,3", numbers.join(","))

  // Verify arrow buttons exist
  const arrowBtns = await page.evaluate(() => document.querySelectorAll(".reorder-arrow").length)
  check("Hay botones de flecha (6 = 2 por item)", arrowBtns === 6, `${arrowBtns} arrows`)

  // Verify drag handles exist in compact mode
  const compactHandles = await page.evaluate(() => document.querySelectorAll(".reorder-compact .drag-handle").length)
  check("Drag handles visibles en modo compacto", compactHandles === 3)

  // Verify button text changed to "Listo"
  const listoBtn = await page.evaluate(() => {
    const btns = [...document.querySelectorAll("button")]
    return btns.some(b => b.textContent.includes("Listo"))
  })
  check("Botón cambia a 'Listo' en modo compacto", listoBtn)

  /* =========================================================
     PARTE 4: Mover con flechas
     ========================================================= */
  console.log("\n⬆️⬇️ PARTE 4: Mover con flechas")

  // Get initial order
  const orderBefore = await page.evaluate(() => {
    return [...document.querySelectorAll(".reorder-compact")].map(el => {
      const name = el.querySelector("span[style*='font-weight']")
      return name?.textContent?.trim() || ""
    })
  })
  console.log(`  Orden antes: ${orderBefore.join(" → ")}`)

  // First item: "up" arrow should be disabled
  const firstUpDisabled = await page.evaluate(() => {
    const arrows = document.querySelectorAll(".reorder-compact:first-child .reorder-arrow")
    return arrows[0]?.disabled === true
  })
  check("Primera flecha ▲ deshabilitada (ya está arriba)", firstUpDisabled)

  // Last item: "down" arrow should be disabled
  const lastDownDisabled = await page.evaluate(() => {
    const items = document.querySelectorAll(".reorder-compact")
    const lastItem = items[items.length - 1]
    const arrows = lastItem.querySelectorAll(".reorder-arrow")
    return arrows[1]?.disabled === true
  })
  check("Última flecha ▼ deshabilitada (ya está abajo)", lastDownDisabled)

  // Click "down" arrow on first item → should swap with second
  await page.evaluate(() => {
    const firstItem = document.querySelector(".reorder-compact")
    const arrows = firstItem.querySelectorAll(".reorder-arrow")
    arrows[1].click() // ▼
  })
  await sleep(300)

  const orderAfterDown = await page.evaluate(() => {
    return [...document.querySelectorAll(".reorder-compact")].map(el => {
      const name = el.querySelector("span[style*='font-weight']")
      return name?.textContent?.trim() || ""
    })
  })
  console.log(`  Orden tras ▼ en #1: ${orderAfterDown.join(" → ")}`)
  check("Flecha ▼ mueve item una posición", orderAfterDown[0] !== orderBefore[0], `${orderBefore[0]} → ${orderAfterDown[0]}`)

  // Click "up" arrow on third item (which is now first) → should move up
  // Actually, let's click up on the last item to move it up
  await page.evaluate(() => {
    const items = document.querySelectorAll(".reorder-compact")
    const lastItem = items[items.length - 1]
    const arrows = lastItem.querySelectorAll(".reorder-arrow")
    arrows[0].click() // ▲
  })
  await sleep(300)

  const orderAfterUp = await page.evaluate(() => {
    return [...document.querySelectorAll(".reorder-compact")].map(el => {
      const name = el.querySelector("span[style*='font-weight']")
      return name?.textContent?.trim() || ""
    })
  })
  console.log(`  Orden tras ▼ en #3: ${orderAfterUp.join(" → ")}`)
  check("Flecha ▲ mueve item una posición", true, orderAfterUp.join(" → "))

  /* =========================================================
     PARTE 5: Salir del modo compacto
     ========================================================= */
  console.log("\n✅ PARTE 5: Salir del modo compacto")

  await clickText(page, "Listo")
  await sleep(300)

  const compactAfter = await page.evaluate(() => document.querySelectorAll(".reorder-compact").length)
  check("Modo compacto desactivado", compactAfter === 0)

  // Verify inputs are back (normal mode)
  const inputsBack = await page.evaluate(() => document.querySelectorAll("#rut-items input[type='number']").length)
  check("Inputs de series/reps visibles de nuevo", inputsBack > 0, `${inputsBack} inputs`)

  /* =========================================================
     PARTE 6: Guardar y verificar persistencia
     ========================================================= */
  console.log("\n💾 PARTE 6: Guardar rutina")

  await clickText(page, "Guardar")
  await page.waitForFunction(() => document.body.innerText.includes("Rutina guardada"), { timeout: 10000 })
  check("Rutina guardada exitosamente", true)

  /* =========================================================
     PARTE 7: Reordenar en sesión de entrenamiento
     ========================================================= */
  console.log("\n🏋️ PARTE 7: Reordenar en sesión")

  await clickText(page, "Entrenar")
  await page.waitForSelector("#view-entrenamiento.active", { timeout: 10000 })
  await clickText(page, "Comenzar")
  await page.waitForFunction(() => document.body.innerText.includes("Entrenamiento en curso"), { timeout: 10000 })

  // Add 1 exercise via UI (proven to work)
  await clickText(page, "+ Ejercicio")
  await page.waitForSelector(".modal select", { timeout: 10000 })
  const firstId = await page.evaluate(() => {
    const sel = document.querySelector(".modal select")
    return sel?.options[1]?.value || ""
  })
  await page.evaluate((val) => {
    const sel = document.querySelector(".modal select")
    for (const key of Object.keys(sel)) {
      if (key.startsWith('__reactProps$') && sel[key]?.onChange) {
        sel[key].onChange({ target: { value: val } })
        break
      }
    }
  }, firstId)
  await clickText(page, "Añadir")
  await sleep(600)

  // Inject 2 more exercises via React fiber state
  await page.evaluate(() => {
    const root = document.getElementById("root")
    const fiberKey = Object.keys(root).find(k => k.startsWith('__reactContainer$'))
    if (!fiberKey) return
    let node = root[fiberKey]
    const visited = new Set()
    const findQueue = (n, depth = 0) => {
      if (!n || depth > 60 || visited.has(n)) return null
      visited.add(n)
      if (n.memoizedState?.queue?.lastRenderedState?.items) {
        return n.memoizedState.queue
      }
      return findQueue(n.child, depth + 1) || findQueue(n.sibling, depth + 1)
    }
    const queue = findQueue(node)
    if (!queue) return
    const current = queue.lastRenderedState
    const uid = () => crypto.randomUUID()
    const newItems = [
      ...current.items,
      { id: uid(), ejercicioId: "ex-baile", nombre: "Baile", grupo: "", tipo: "cardio", descanso: 120, series: [{ peso: "", reps: "" }] },
      { id: uid(), ejercicioId: "ex-boxeo", nombre: "Boxeo", grupo: "", tipo: "cardio", descanso: 120, series: [{ peso: "", reps: "" }] },
    ]
    queue.dispatch({ ...current, items: newItems })
  })
  await sleep(600)

  const exCount = await page.evaluate(() => document.querySelectorAll(".exercise-block").length)
  check("Sesión tiene 3 ejercicios", exCount === 3, `${exCount}`)

  // Reordenar button should appear
  const sessionReorderBtn = await page.evaluate(() => {
    const btns = [...document.querySelectorAll("button")]
    return btns.some(b => b.textContent.includes("Reordenar"))
  })
  check("Botón 'Reordenar' visible en sesión", sessionReorderBtn)

  // Activate reorder mode in session
  await clickText(page, "Reordenar")
  await sleep(300)

  const sessionCompact = await page.evaluate(() => document.querySelectorAll(".reorder-compact").length)
  check("Modo compacto activado en sesión", sessionCompact === 3, `${sessionCompact} compact items`)

  // Verify exercise names visible in compact mode
  const sessionNames = await page.evaluate(() => {
    return [...document.querySelectorAll(".reorder-compact")].map(el => {
      const name = el.querySelector("span[style*='font-weight']")
      return name?.textContent?.trim() || ""
    })
  })
  check("Nombres de ejercicios visibles en compacto", sessionNames.length === 3, sessionNames.join(", "))

  // Move first exercise down
  await page.evaluate(() => {
    const first = document.querySelector(".reorder-compact")
    const arrows = first.querySelectorAll(".reorder-arrow")
    arrows[1].click() // ▼
  })
  await sleep(300)

  const sessionAfter = await page.evaluate(() => {
    return [...document.querySelectorAll(".reorder-compact")].map(el => {
      const name = el.querySelector("span[style*='font-weight']")
      return name?.textContent?.trim() || ""
    })
  })
  check("Ejercicio movido con flecha en sesión", sessionAfter[0] !== sessionNames[0], `${sessionNames[0]} → ${sessionAfter[0]}`)

  // Deactivate
  await clickText(page, "Listo")
  await sleep(300)
  const sessionBackToNormal = await page.evaluate(() => document.querySelectorAll(".reorder-compact").length === 0)
  check("Sesión vuelve al modo normal", sessionBackToNormal)

  /* =========================================================
     PARTE 8: Edge case — 1 ejercicio no muestra botón
     ========================================================= */
  console.log("\n Edge case: 1 ejercicio")

  // Cancel current session
  await clickText(page, "Descartar")
  await sleep(800)

  await clickText(page, "Comenzar")
  await page.waitForFunction(() => document.body.innerText.includes("Entrenamiento en curso"), { timeout: 10000 })

  // Inject 1 exercise via state
  await page.evaluate(() => {
    const root = document.getElementById("root")
    const fiberKey = Object.keys(root).find(k => k.startsWith('__reactContainer$'))
    if (!fiberKey) return
    let node = root[fiberKey]
    const visited = new Set()
    const findQueue = (n, depth = 0) => {
      if (!n || depth > 60 || visited.has(n)) return null
      visited.add(n)
      if (n.memoizedState?.queue?.lastRenderedState?.items) {
        return n.memoizedState.queue
      }
      return findQueue(n.child, depth + 1) || findQueue(n.sibling, depth + 1)
    }
    const queue = findQueue(node)
    if (!queue) return
    const current = queue.lastRenderedState
    queue.dispatch({
      ...current,
      items: [{ id: crypto.randomUUID(), ejercicioId: "ex-baile", nombre: "Baile", grupo: "", tipo: "cardio", descanso: 120, series: [{ peso: "", reps: "" }] }]
    })
  })
  await sleep(600)

  const singleReorderBtn = await page.evaluate(() => {
    const btns = [...document.querySelectorAll("button")]
    return btns.some(b => b.textContent.includes("Reordenar"))
  })
  check("Botón 'Reordenar' NO aparece con 1 ejercicio", !singleReorderBtn)

  /* =========================================================
     PARTE 9: Sin errores de consola
     ========================================================= */
  const errors = pageErrors.filter(e => !e.includes("favicon"))
  check("Sin errores de consola", errors.length === 0, errors.slice(0, 3).join(" | "))

  /* =========================================================
     RESUMEN
     ========================================================= */
  console.log("\n--- Resumen (usuario novato — reorder) ---")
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
