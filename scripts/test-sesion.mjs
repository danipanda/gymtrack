/* Test: la sesión en curso sobrevive a cambios de pestaña y recargas, se guardan
   series con 0 kg y el ±15 del descanso.  Uso: npm run build && node scripts/test-sesion.mjs */
import puppeteer from 'puppeteer-core'
import { spawn } from 'child_process'
import { fileURLToPath } from 'url'
import fs from 'fs'

const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe"
const PORT = 4179
const BASE = `http://localhost:${PORT}/?demo=1`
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
  const click = async (t) => {
    await page.evaluate((t) => {
      const b = [...document.querySelectorAll("button")].filter(b => b.textContent.includes(t)).at(-1)
      if (!b) throw new Error("Botón no encontrado: " + t)
      b.click()
    }, t)
    await sleep(250)
  }
  const escribir = (sel, i, v, proto = "HTMLInputElement") => page.evaluate((sel, i, v, proto) => {
    const el = document.querySelectorAll(sel)[i]
    Object.getOwnPropertyDescriptor(window[proto].prototype, "value").set.call(el, v)
    el.dispatchEvent(new Event(proto === "HTMLSelectElement" ? "change" : "input", { bubbles: true }))
  }, sel, i, v, proto)
  const valores = () => page.$$eval(".srow input", els => els.map(e => e.value))
  const datos = () => page.evaluate(() => JSON.parse(localStorage.getItem("gymtrack_demo_v1")).entrenamientos)
  const guardada = () => page.evaluate(() => localStorage.getItem("gymtrack_sesion_v1_demo-user"))
  const empezar = async () => { await click("Entrenar"); await escribir("select", 0, "r", "HTMLSelectElement"); await click("Comenzar") }

  await page.goto(BASE)
  await page.evaluate(() => {
    localStorage.clear()
    localStorage.setItem("gymtrack_demo_v1", JSON.stringify({
      ejercicios: [
        { id: "a", nombre: "Press", grupo: "pecho", tipo: "fuerza", descanso: 120 },
        { id: "d", nombre: "Dominadas", grupo: "espalda", tipo: "fuerza", descanso: 120 }],
      rutinas: [{ id: "r", nombre: "R", items: [{ ejercicioId: "a", series: 2, reps: 8 }, { ejercicioId: "d", series: 2, reps: 8 }] }],
      entrenamientos: [{ id: "e0", fecha: "2026-01-05", nombre: "Previo", estrellas: [], ejercicios: [
        { ejercicioId: "a", nombre: "Press", grupo: "pecho", tipo: "fuerza", series: [{ peso: 70, reps: 8, rpe: 8 }, { peso: 75, reps: 8, rpe: 8 }] }] }]
    }))
  })
  await page.goto(BASE, { waitUntil: "networkidle0" })

  // 1. La sesión no se pierde
  await empezar()
  await escribir(".srow input", 0, "80"); await escribir(".srow input", 1, "8")
  await escribir(".srow input", 3, "6")                                          // Press 2: solo reps → 75 kg anteriores
  await escribir(".srow input", 4, "0"); await escribir(".srow input", 5, "10")  // Dominadas 1: 0 kg
  await escribir(".srow input", 6, "20")                                         // Dominadas 2: peso sin reps
  await click("Progreso"); await click("Entrenar")
  check((await valores()).join() === "80,8,,6,0,10,20,", "Sigue tras cambiar de pestaña: " + await valores())
  await page.reload({ waitUntil: "networkidle0" })
  await click("Entrenar")
  check((await valores()).join() === "80,8,,6,0,10,20,", "Sigue tras recargar la página")

  // 3. Descanso ±15
  const seg = async () => { const [m, s] = (await page.$eval(".timer-clock", e => e.textContent)).split(":").map(Number); return m * 60 + s }
  await page.evaluate(() => document.querySelector(".rpe-desktop-btn").click()); await sleep(200)
  await page.evaluate(() => document.querySelectorAll(".rpe-btn")[6].click()); await sleep(3200)
  const t0 = await seg(); await click("+15"); const t1 = await seg()
  check(t0 < 120 && Math.abs(t1 - t0 - 15) <= 1, `+15 suma 15 s a lo que queda: ${t0} → ${t1}`)
  await click("-15"); const t2 = await seg()
  check(Math.abs(t1 - t2 - 15) <= 1, `-15 resta 15 s: ${t1} → ${t2}`)
  for (let i = 0; i < 8; i++) await click("-15")
  await sleep(500)
  check(await seg() === 0 && await page.$eval(".timer-modal h3", e => e.textContent) === "¡Tiempo!", "Al llegar a 0 avisa")
  await click("+15")
  check(await seg() >= 14, "+15 tras terminar da 15 s más")
  await click("Omitir")

  // 2. Series con 0 kg
  await click("Finalizar y guardar"); await click("Guardar sin foto"); await sleep(400)
  const ent = (await datos()).find(e => e.id !== "e0")
  const res = ent.ejercicios.map(x => x.nombre + ":" + x.series.map(s => `${s.peso}x${s.reps}`).join("+")).join(" ")
  check(res === "Press:80x8+75x6 Dominadas:0x10", "Guardado con 0 kg y peso anterior: " + res)
  check((await page.evaluate(() => document.body.innerText)).includes("1 serie(s) sin repeticiones"), "Avisa de la serie sin repeticiones")
  check(await guardada() === null, "La sesión guardada se limpia al finalizar")

  await empezar(); await click("Descartar")
  check(await guardada() === null, "Y también al descartar")
  check(!errores.length, "Sin errores JS " + errores.join("; "))
} catch (e) {
  console.error("ERROR:", e); fallos++
} finally {
  await browser?.close()
  server.kill()
  console.log(`\n--- Resumen ---\n${total - fallos}/${total} correctos`)
  process.exit(fallos ? 1 : 0)
}
