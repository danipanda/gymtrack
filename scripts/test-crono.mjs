/* Test: cronómetro del entrenamiento (cuenta, pausa, sobrevive a recargas), duración
   editable al finalizar y en el Historial.  Uso: npm run build && node scripts/test-crono.mjs */
import puppeteer from 'puppeteer-core'
import { spawn } from 'child_process'
import { fileURLToPath } from 'url'
import fs from 'fs'

const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe"
const PORT = 4181
const BASE = `http://localhost:${PORT}/?demo=1`
const CLAVE = "gymtrack_sesion_v1_demo-user"
const viteBin = fileURLToPath(new URL("../node_modules/vite/bin/vite.js", import.meta.url))
const server = spawn(process.execPath, [viteBin, "preview", "--port", String(PORT), "--strictPort"], { stdio: "ignore" })
const sleep = (ms) => new Promise(r => setTimeout(r, ms))
let fallos = 0, total = 0, browser
const check = (ok, msg) => { total++; console.log((ok ? "✓ " : "✗ ") + msg); if (!ok) fallos++ }

try {
  for (let i = 0; i < 40; i++) { try { if ((await fetch(BASE)).ok) break } catch { /* arrancando */ } await sleep(300) }
  browser = await puppeteer.launch({ executablePath: fs.existsSync(EDGE) ? EDGE : CHROME, headless: "new" })
  const page = await browser.newPage()
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true })
  const errores = []
  page.on("pageerror", e => errores.push(e.message))
  page.on("dialog", d => d.accept())
  const click = async (t, sel = "button") => {
    await page.evaluate((t, sel) => {
      const b = [...document.querySelectorAll(sel)].filter(b => b.textContent.includes(t)).at(-1)
      if (!b) throw new Error("No encontrado: " + t)
      b.click()
    }, t, sel)
    await sleep(250)
  }
  const escribir = (sel, i, v, proto = "HTMLInputElement") => page.evaluate((sel, i, v, proto) => {
    const el = document.querySelectorAll(sel)[i]
    Object.getOwnPropertyDescriptor(window[proto].prototype, "value").set.call(el, v)
    el.dispatchEvent(new Event(proto === "HTMLSelectElement" ? "change" : "input", { bubbles: true }))
  }, sel, i, v, proto)
  const reloj = async () => {
    const t = (await page.$eval(".crono-tiempo", e => e.textContent)).replace("⏱", "").trim().split(":").map(Number)
    return t.reduce((a, n) => a * 60 + n, 0)
  }
  const texto = () => page.evaluate(() => document.body.innerText)
  const datos = () => page.evaluate(() => JSON.parse(localStorage.getItem("gymtrack_demo_v1")).entrenamientos)

  await page.goto(BASE)
  await page.evaluate(() => {
    localStorage.clear()
    localStorage.setItem("gymtrack_demo_v1", JSON.stringify({
      ejercicios: [{ id: "a", nombre: "Press", grupo: "pecho", tipo: "fuerza", descanso: 120 }],
      rutinas: [{ id: "r", nombre: "R", items: [{ ejercicioId: "a", series: 1, reps: 8 }] }],
      entrenamientos: []
    }))
  })
  await page.goto(BASE, { waitUntil: "networkidle0" })

  // 1. Arranca solo y cuenta
  await click("Entrenar"); await escribir("select", 0, "r", "HTMLSelectElement"); await click("Comenzar")
  const s0 = await reloj()
  await sleep(2200)
  const s1 = await reloj()
  check(s0 <= 1 && s1 >= 2, `Arranca solo al empezar y cuenta: ${s0} → ${s1} s`)

  // 2. Pausa y reanuda
  await click("Pausar")
  const p0 = await reloj(); await sleep(1600); const p1 = await reloj()
  check(p0 === p1 && await page.$(".crono-sesion.pausado"), `En pausa no avanza: ${p0} = ${p1}`)
  await click("Reanudar"); await sleep(1200)
  check(await reloj() > p1, "Al reanudar sigue contando")

  // 3. Sigue contando con la app cerrada (se calcula por la hora)
  await page.evaluate((k) => {
    const s = JSON.parse(localStorage.getItem(k))
    s.crono = { acumulado: 0, desde: Date.now() - 45 * 60000 }
    localStorage.setItem(k, JSON.stringify(s))
  }, CLAVE)
  await page.reload({ waitUntil: "networkidle0" }); await click("Entrenar")
  const r = await reloj()
  check(r >= 45 * 60 && r < 45 * 60 + 5, `Tras recargar: ${r} s (45 min)`)

  // 4. Al finalizar, duración rellena y editable
  await escribir(".srow input", 0, "60"); await escribir(".srow input", 1, "8")
  await click("Finalizar y guardar")
  const pre = await page.$eval(".modal input[type=number]", e => e.value)
  check(pre === "45", "Finalizar propone 45 min: " + pre)
  await escribir(".modal input[type=number]", 0, "50")
  await click("Guardar sin foto"); await sleep(400)
  check((await datos())[0]?.duracion === 3000, "Guarda 50 min = 3000 s: " + (await datos())[0]?.duracion)

  // 5. Historial: se ve y se edita
  await click("Historial")
  check((await texto()).includes("⏱ 50 min"), "El Historial muestra la duración")
  await click("Ver →", ".history-item")
  await click("Editar")
  await escribir(".modal input[type=number]", 0, "65")
  await page.evaluate(() => [...document.querySelectorAll(".modal button")].find(b => b.textContent.trim() === "Guardar").click())
  await sleep(300)
  check((await datos())[0]?.duracion === 3900 && (await texto()).includes("1 h 05 min"), "Editar en el detalle: 1 h 05 min")

  // 6. Sesión de antes del cronómetro: empieza a contar al abrirla
  await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ id: "x", fecha: "2026-12-16", nombre: "", items: [] })), CLAVE)
  await page.reload({ waitUntil: "networkidle0" }); await click("Entrenar")
  check(await reloj() <= 2, "Sesión antigua sin cronómetro arranca desde 0")

  check(!errores.length, "Sin errores JS " + errores.join("; "))
} catch (e) {
  console.error("ERROR:", e); fallos++
} finally {
  await browser?.close()
  server.kill()
  console.log(`\n--- Resumen ---\n${total - fallos}/${total} correctos`)
  process.exit(fallos ? 1 : 0)
}
