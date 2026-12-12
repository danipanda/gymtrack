/* Test: muñeco semanal, orden del calendario, colores baile, ejercicios
   contabilizados y plantilla desde historial.  Uso: npm run build && node scripts/test-calendario-muneco.mjs */
import puppeteer from 'puppeteer-core'
import { spawn } from 'child_process'
import { fileURLToPath } from 'url'
import fs from 'fs'

const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe"
const executablePath = fs.existsSync(EDGE) ? EDGE : CHROME
const PORT = 4175
const BASE = `http://localhost:${PORT}/?demo=1`
const OUT = process.env.OUT_DIR || "."
const viteBin = fileURLToPath(new URL("../node_modules/vite/bin/vite.js", import.meta.url))
const server = spawn(process.execPath, [viteBin, "preview", "--port", String(PORT), "--strictPort"], { stdio: "ignore" })
const sleep = (ms) => new Promise(r => setTimeout(r, ms))
let fallos = 0, total = 0
const check = (ok, msg) => { total++; console.log((ok ? "✓ " : "✗ ") + msg); if (!ok) fallos++ }

const pad = n => String(n).padStart(2, "0")
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const hoy = new Date()
const lunes = new Date(hoy); lunes.setDate(hoy.getDate() - ((hoy.getDay() + 6) % 7))
const semanaPasada = new Date(lunes); semanaPasada.setDate(lunes.getDate() - 3)
const S = (n, peso, reps) => Array.from({ length: n }, () => ({ peso, reps, rpe: 8 }))
const data = {
  schemaVersion: 4, rutinas: [], records: {},
  entrenamientos: [
    { id: "e1", fecha: iso(hoy), nombre: "Empuje", ejercicios: [
      { ejercicioId: "ex-pressbanca", nombre: "Press de banca", grupo: "pecho", tipo: "fuerza", series: S(10, 80, 8) },
      { ejercicioId: "ex-curl-biceps", nombre: "Curl & press", grupo: "brazos", tipo: "fuerza", series: S(4, 15, 10) } ] },
    { id: "e2", fecha: iso(hoy), nombre: "Baile", ejercicios: [
      { ejercicioId: "ex-baile", nombre: "Baile", grupo: "", tipo: "cardio", series: S(1, 75, 1) } ] },
    { id: "e3", fecha: iso(semanaPasada), nombre: "Pierna", ejercicios: [
      { ejercicioId: "ex-sentadilla", nombre: "Sentadilla", grupo: "pierna-anterior", tipo: "fuerza", series: S(5, 100, 5) } ] }
  ]
}

try {
  for (let i = 0; i < 40; i++) { try { if ((await fetch(BASE)).ok) break } catch {} await sleep(500) }
  const browser = await puppeteer.launch({ executablePath, headless: "new", args: ["--no-sandbox"] })
  const page = await browser.newPage()
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  const errores = []
  page.on("pageerror", e => errores.push(e.message))
  await page.goto(BASE)
  await page.evaluate((d) => localStorage.setItem("gymtrack_demo_v1", JSON.stringify(d)), { ...data, ejercicios: [
    { id: "ex-pressbanca", nombre: "Press de banca", grupo: "pecho", tipo: "fuerza", descanso: 150 },
    { id: "ex-curl-biceps", nombre: "Curl bíceps", grupo: "brazos", tipo: "fuerza", descanso: 90 },
    { id: "ex-sentadilla", nombre: "Sentadilla", grupo: "pierna-anterior", tipo: "fuerza", descanso: 150 },
    { id: "ex-baile", nombre: "Baile", grupo: "cardio", tipo: "cardio", tiempoDefecto: 75, descanso: 90 }] })
  await page.goto(BASE, { waitUntil: "networkidle0" })
  await page.waitForSelector(".cal-grid")

  // Orden de tarjetas
  const titulos = await page.$$eval(".card h3", hs => hs.map(h => h.textContent))
  const idx = (t) => titulos.findIndex(x => x.includes(t))
  check(idx("Progreso semanal") < idx("Series por parte") && idx("Series por parte") < idx("Comparativa") && idx("Comparativa") < idx("Estrellas"),
    "Orden: muñeco → series → resumen → estrellas (" + titulos.join(" | ") + ")")

  // Overscroll
  const osb = await page.evaluate(() => getComputedStyle(document.body).overscrollBehaviorY)
  check(osb === "none", "overscroll-behavior-y del body = none")

  // Colores calendario
  const dia = await page.evaluate((f) => {
    const d = [...document.querySelectorAll(".cal-day.workout")]
    return d.map(x => ({ cls: x.className, bg: getComputedStyle(x).backgroundImage }))
  })
  check(dia.some(d => d.cls.includes("dance")), "Día con baile marcado como .dance (verde)")

  // Muñeco: pecho 10/10 → verde, espalda 0 → rojo
  const fill = await page.evaluate(() => {
    const f = (p) => document.querySelector(`.cuerpo-body g[data-parte="${p}"] path`)?.getAttribute("fill")
    return { pecho: f("pecho"), espalda: f("espalda"), brazos: f("brazos"), cardio: f("cardio") }
  })
  check(fill.pecho === "rgb(34,197,94)", "Pecho 10/10 en verde: " + fill.pecho)
  check(fill.espalda === "rgb(239,68,68)", "Espalda 0 en rojo: " + fill.espalda)
  console.log("  brazos(4/8):", fill.brazos, " cardio(1/3):", fill.cardio)
  const pierna = await page.$eval(".cuerpo-row:nth-child(4) .vl", el => el.textContent)
  const cardioCore = await page.$$eval(".cuerpo-row .vl", els => [els[5].textContent, els[6].textContent])
  check(cardioCore[0] === "1/3" && cardioCore[1] === "0/6", "Cardio sin grupo cuenta en Cardio, no en Core: " + cardioCore)
  check(titulos.some(t => t.includes("últimos 30 días")), "Series por parte corporal = últimos 30 días")
  check(pierna === "0/10", "Pierna anterior de la semana pasada no cuenta (" + pierna + ")")

  await page.screenshot({ path: `${OUT}/muneco.png`, fullPage: true })

  // Click en zona del muñeco → lista
  await page.evaluate(() => document.querySelector('.cuerpo-body g[data-parte="brazos"]').dispatchEvent(new MouseEvent("click", { bubbles: true })))
  await page.waitForSelector(".contab-row")
  const lista = await page.$$eval(".modal .contab-row", rs => rs.map(r => r.textContent))
  check(lista.length === 1 && lista[0].includes("Curl & press"), "Lista brazos semana (sin doble escape): " + lista.join(" / "))
  await page.screenshot({ path: `${OUT}/muneco-lista.png` })
  await page.keyboard.press("Escape")
  await sleep(200)

  // Click en heptágono
  await page.evaluate(() => document.querySelector('svg g[data-parte="pecho"]:not(.zona)').dispatchEvent(new MouseEvent("click", { bubbles: true })))
  await page.waitForSelector(".modal .contab-row")
  const l2 = await page.$$eval(".modal .contab-row", rs => rs.map(r => r.textContent))
  check(l2.some(x => x.includes("Press de banca")), "Heptágono pecho → lista: " + l2.join(" / "))
  await page.keyboard.press("Escape")
  await sleep(200)

  // Historial → plantilla
  await page.evaluate(() => [...document.querySelectorAll(".nav-btn")].find(b => b.textContent.includes("Historial")).click())
  await page.waitForSelector(".history-item")
  await page.evaluate(() => [...document.querySelectorAll(".history-item")].find(h => h.textContent.includes("Empuje")).click())
  await page.waitForSelector(".modal")
  await page.evaluate(() => [...document.querySelectorAll(".modal button")].find(b => b.textContent.includes("Guardar como plantilla")).click())
  await page.waitForSelector('.modal input[type="text"]')
  await page.evaluate(() => {
    const el = document.querySelector('.modal input[type="text"]')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, "Empuje plantilla")
    el.dispatchEvent(new Event("input", { bubbles: true }))
  })
  await page.screenshot({ path: `${OUT}/plantilla.png` })
  await page.evaluate(() => [...document.querySelectorAll(".modal button")].find(b => b.textContent.includes("Guardar plantilla")).click())
  await sleep(3500)
  console.log("  toast:", await page.evaluate(() => document.body.innerText.match(/(Plantilla|Ya existe|Ningún|Escribe).*/g)))
  const rutinas = await page.evaluate(() => JSON.parse(localStorage.getItem("gymtrack_demo_v1")).rutinas)
  const r = rutinas.find(x => x.nombre === "Empuje plantilla")
  check(r && r.items.length === 2 && r.items[0].series === 10 && r.items[0].reps === 8, "Plantilla guardada: " + JSON.stringify(r))

  check(!errores.length, "Sin errores JS " + errores.join("; "))
  await browser.close()
} catch (e) {
  console.error("ERROR:", e); fallos++
} finally {
  server.kill()
  console.log(`
--- Resumen ---
${total - fallos}/${total} correctos`)
  process.exit(fallos ? 1 : 0)
}
