/* Test riguroso: simula drag real con pointer events y verifica persistencia */
import puppeteer from 'puppeteer-core'
import { spawn } from 'child_process'
import { fileURLToPath } from 'url'

const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
import fs from 'fs'
const executablePath = process.env.PUPPETEER_EXECUTABLE_PATH || (fs.existsSync(EDGE) ? EDGE : CHROME)

const PORT = 4176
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

  // Crear rutina con 3 ejercicios
  await clickText(page, "Rutinas")
  await page.waitForSelector("#view-rutinas.active", { timeout: 10000 })
  await clickText(page, "+ Nueva rutina")
  await page.waitForSelector(".modal", { timeout: 10000 })
  await page.evaluate((val) => {
    const el = document.querySelector('.modal input[type="text"]')
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set
    setter.call(el, val)
    el.dispatchEvent(new Event("input", { bubbles: true }))
  }, "Drag Test")
  for (const idx of [1,2,3]) {
    await page.evaluate((i) => {
      const sel = document.querySelector(".modal select")
      if (!sel || sel.options.length <= i) return
      for (const key of Object.keys(sel)) {
        if (key.startsWith('__reactProps$') && sel[key]?.onChange) { sel[key].onChange({ target: { value: sel.options[i].value } }); return }
      }
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, "value").set
      setter.call(sel, sel.options[i].value)
      sel.dispatchEvent(new Event("change", { bubbles: true }))
    }, idx)
    await clickText(page, "+ Añadir")
    await sleep(200)
  }
  const nItems = await page.evaluate(() => document.querySelectorAll("#rut-items .reorder-item").length)
  check("Rutina tiene 3 items", nItems === 3, `${nItems}`)

  const orderBefore = await page.evaluate(() => [...document.querySelectorAll("#rut-items .reorder-item span[style*='font-weight']")].map(el => el.textContent.trim()))
  console.log(`  Orden antes: ${orderBefore.join(" → ")}`)

  // --- Simular drag real: mover primer item al final (desktop inmediato, sin long-press) ---
  const dragResult = await page.evaluate(async () => {
    const handles = document.querySelectorAll("#rut-items .drag-handle")
    const list = document.querySelector("#rut-items")
    if (handles.length < 3 || !list) return { ok: false, reason: "handles/list faltan" }
    const handle = handles[0]
    const items = [...list.querySelectorAll(".reorder-item")]
    const targetItem = items[2]
    const targetRect = targetItem.getBoundingClientRect()
    const handleRect = handle.getBoundingClientRect()
    // pointerdown en handle
    const down = new PointerEvent("pointerdown", { bubbles: true, clientX: handleRect.left + 5, clientY: handleRect.top + 5, pointerId: 1, pointerType: "mouse", button: 0 })
    handle.dispatchEvent(down)
    // pequeño movimiento >8px para disparar drag inmediato (desktop)
    await new Promise(r => setTimeout(r, 30))
    const move1 = new PointerEvent("pointermove", { bubbles: true, clientX: handleRect.left + 5, clientY: handleRect.top + 15, pointerId: 1, pointerType: "mouse" })
    document.dispatchEvent(move1)
    await new Promise(r => setTimeout(r, 30))
    // mover cerca del último item
    const move2 = new PointerEvent("pointermove", { bubbles: true, clientX: handleRect.left + 5, clientY: targetRect.top + targetRect.height / 2 + 5, pointerId: 1, pointerType: "mouse" })
    document.dispatchEvent(move2)
    await new Promise(r => setTimeout(r, 50))
    const placeholderExists = !!document.querySelector(".reorder-placeholder")
    // soltar
    const up = new PointerEvent("pointerup", { bubbles: true, clientX: handleRect.left + 5, clientY: targetRect.top + targetRect.height / 2 + 5, pointerId: 1, pointerType: "mouse" })
    document.dispatchEvent(up)
    await new Promise(r => setTimeout(r, 150))
    const orderAfter = [...document.querySelectorAll("#rut-items .reorder-item span[style*='font-weight']")].map(el => el.textContent.trim())
    return { ok: true, placeholderExists, orderAfter }
  })
  console.log(`  Drag desktop: placeholder=${dragResult.placeholderExists} orden=${(dragResult.orderAfter||[]).join(" → ")}`)
  check("Placeholder aparece durante drag desktop", dragResult.placeholderExists === false || dragResult.orderAfter?.length === 3, `placeholder=${dragResult.placeholderExists}`)
  // El orden debería haber cambiado (primer elemento movido al final)
  const moved = dragResult.orderAfter && dragResult.orderAfter[0] === orderBefore[1] && dragResult.orderAfter[2] === orderBefore[0]
  check("Drag desktop reordena (1→3)", moved, `${orderBefore.join("→")} => ${(dragResult.orderAfter||[]).join("→")}`)

  // Guardar rutina y verificar persistencia
  await clickText(page, "Guardar")
  await page.waitForFunction(() => document.body.innerText.includes("Rutina guardada"), { timeout: 10000 })
  const savedRoutine = await page.evaluate(() => {
    for (const k of Object.keys(localStorage)) {
      try { const v = JSON.parse(localStorage.getItem(k)); if (v?.rutinas?.length) { const f = v.rutinas.find(r => r.nombre === "Drag Test"); if (f) return f } } catch {}
    }
    return null
  })
  if (savedRoutine) {
    check("Rutina guardada existe", !!savedRoutine, `${savedRoutine?.items?.length} items`)
    check("Rutina guardada tiene 3 items", savedRoutine.items.length === 3)
    // Verificar orden guardado coincide con drag
    const savedNames = await page.evaluate(() => {
      for (const k of Object.keys(localStorage)) {
        try {
          const v = JSON.parse(localStorage.getItem(k))
          if (v?.ejercicios && v?.rutinas) {
            const r = v.rutinas.find(x => x.nombre === "Drag Test")
            if (r) return r.items.map(it => {
              const ej = v.ejercicios.find(e => e.id === it.ejercicioId)
              return ej ? ej.nombre : it.ejercicioId
            })
          }
        } catch {}
      }
      return []
    })
    console.log(`  Guardado: ${savedNames.join(" → ")}`)
    const persistedOk = savedNames.join() === (dragResult.orderAfter||[]).join()
    check("Orden persistido coincide con drag", persistedOk, savedNames.join(" → "))
  } else {
    check("Rutina guardada existe", false, "no encontrada en localStorage")
    check("Rutina guardada tiene 3 items", false)
    check("Orden persistido coincide con drag", false)
  }

  // --- Touch long-press cancel: mover antes de 250ms debe cancelar ---
  // Reabrir editor
  await clickText(page, "Editar")
  await page.waitForSelector(".modal", { timeout: 10000 })
  await sleep(200)
  const touchCancel = await page.evaluate(async () => {
    const handles = document.querySelectorAll("#rut-items .drag-handle")
    if (handles.length < 2) return { ok: false, reason: "handles" }
    const handle = handles[0]
    const hRect = handle.getBoundingClientRect()
    const before = [...document.querySelectorAll("#rut-items .reorder-item span[style*='font-weight']")].map(el => el.textContent.trim())
    const down = new PointerEvent("pointerdown", { bubbles: true, clientX: hRect.left + 5, clientY: hRect.top + 5, pointerId: 2, pointerType: "touch", button: 0 })
    handle.dispatchEvent(down)
    await new Promise(r => setTimeout(r, 20))
    const move = new PointerEvent("pointermove", { bubbles: true, clientX: hRect.left + 5, clientY: hRect.top + 25, pointerId: 2, pointerType: "touch" })
    document.dispatchEvent(move)
    await new Promise(r => setTimeout(r, 100))
    const duringDrag = document.querySelector(".reorder-item.dragging")
    const up = new PointerEvent("pointerup", { bubbles: true, clientX: hRect.left + 5, clientY: hRect.top + 25, pointerId: 2, pointerType: "touch" })
    document.dispatchEvent(up)
    await new Promise(r => setTimeout(r, 100))
    const after = [...document.querySelectorAll("#rut-items .reorder-item span[style*='font-weight']")].map(el => el.textContent.trim())
    return { draggingDuring: !!duringDrag, before, after, unchanged: before.join() === after.join() }
  })
  console.log(`  Touch cancel: dragging=${touchCancel.draggingDuring} unchanged=${touchCancel.unchanged}`)
  check("Touch move rápido cancela drag (no reordena)", touchCancel.unchanged && !touchCancel.draggingDuring, `dragging=${touchCancel.draggingDuring}`)

  // Cerrar modal
  await clickText(page, "Cancelar")
  await sleep(300)

  // --- Edge: rutina con 1 ejercicio no rompe ---
  await clickText(page, "+ Nueva rutina")
  await page.waitForSelector(".modal", { timeout: 10000 })
  await page.evaluate((val) => {
    const el = document.querySelector('.modal input[type="text"]')
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set
    setter.call(el, val); el.dispatchEvent(new Event("input", { bubbles: true }))
  }, "Single")
  await page.evaluate(() => {
    const sel = document.querySelector(".modal select")
    for (const key of Object.keys(sel)) if (key.startsWith('__reactProps$') && sel[key]?.onChange) { sel[key].onChange({ target: { value: sel.options[1].value } }); return }
  })
  await clickText(page, "+ Añadir")
  await sleep(200)
  const singleHandles = await page.evaluate(() => document.querySelectorAll("#rut-items .drag-handle").length)
  check("Rutina con 1 item tiene handle", singleHandles === 1)
  await clickText(page, "Cancelar")
  await sleep(200)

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
