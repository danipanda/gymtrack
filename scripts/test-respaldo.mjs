/* Test: el respaldo exportado lleva schemaVersion (importarlo no reañade ejercicios borrados),
   importar regenera los informes y los récords de ejercicios fuera del catálogo muestran su nombre.
   Uso: npm run build && node scripts/test-respaldo.mjs */
import puppeteer from 'puppeteer-core'
import { spawn } from 'child_process'
import { fileURLToPath } from 'url'
import fs from 'fs'
import os from 'os'
import path from 'path'

const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe"
const PORT = 4183
const BASE = `http://localhost:${PORT}/?demo=1`
const viteBin = fileURLToPath(new URL("../node_modules/vite/bin/vite.js", import.meta.url))
const server = spawn(process.execPath, [viteBin, "preview", "--port", String(PORT), "--strictPort"], { stdio: "ignore" })
const sleep = (ms) => new Promise(r => setTimeout(r, ms))
let fallos = 0, total = 0, browser
const check = (ok, msg) => { total++; console.log((ok ? "✓ " : "✗ ") + msg); if (!ok) fallos++ }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "gymtrack-respaldo-"))

const pad = n => String(n).padStart(2, "0")
const hoy = new Date()
const mesPasado = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 10)
const fechaPasada = `${mesPasado.getFullYear()}-${pad(mesPasado.getMonth() + 1)}-10`
const mk = fechaPasada.slice(0, 7)

try {
  for (let i = 0; i < 40; i++) { try { if ((await fetch(BASE)).ok) break } catch { /* arrancando */ } await sleep(300) }
  browser = await puppeteer.launch({ executablePath: fs.existsSync(EDGE) ? EDGE : CHROME, headless: "new" })
  const page = await browser.newPage()
  await page.setViewport({ width: 390, height: 844 })
  const errores = []
  page.on("pageerror", e => errores.push(e.message))
  page.on("dialog", d => d.accept())
  const click = async (t) => {
    await page.evaluate((t) => {
      const b = [...document.querySelectorAll("button")].filter(b => b.textContent.includes(t)).at(-1)
      if (!b) throw new Error("Botón no encontrado: " + t)
      b.click()
    }, t)
    await sleep(300)
  }

  await page.goto(BASE)
  await page.evaluate((fecha) => {
    localStorage.clear()
    localStorage.setItem("gymtrack_demo_v1", JSON.stringify({
      ejercicios: [{ id: "ex-pressbanca", nombre: "Press de banca", grupo: "pecho", tipo: "fuerza" }],
      rutinas: [],
      entrenamientos: [{ id: "e1", fecha, nombre: "Antigua", estrellas: [], ejercicios: [
        { ejercicioId: "ex-pressbanca", nombre: "Press de banca", grupo: "pecho", tipo: "fuerza", series: [{ peso: 60, reps: 8 }] },
        { ejercicioId: "id-viejo-123", nombre: "Ejercicio retirado", grupo: "espalda", tipo: "fuerza", series: [{ peso: 30, reps: 10 }] }] }]
    }))
  }, fechaPasada, mk)
  // La app genera el informe del mes pasado; se marca como antiguo para ver que se regenera
  await page.goto(BASE, { waitUntil: "networkidle0" }); await sleep(800)
  await page.evaluate((mk) => {
    const infs = JSON.parse(localStorage.getItem("gymtrack_demo_informes_v1"))
    infs.find(i => i.mes === mk).obsoleto = "INFORME-ANTIGUO"
    localStorage.setItem("gymtrack_demo_informes_v1", JSON.stringify(infs))
  }, mk)
  await page.goto(BASE, { waitUntil: "networkidle0" })

  // 1. Récords de ejercicios fuera del catálogo con su nombre
  await click("Progreso"); await sleep(400)
  const nombres = await page.$$eval(".record-name", els => els.map(e => e.textContent))
  check(nombres.includes("Ejercicio retirado") && !nombres.some(n => n.includes("id-viejo")), "Récords con nombre del historial: " + nombres.join(", "))

  // 2. El respaldo exportado lleva schemaVersion
  await page.evaluate(() => {
    const orig = URL.createObjectURL
    URL.createObjectURL = (blob) => { blob.text().then(t => { window.__respaldo = t }); return orig(blob) }
  })
  await click("Historial"); await click("Exportar respaldo"); await sleep(300)
  const respaldo = JSON.parse(await page.evaluate(() => window.__respaldo))
  check(respaldo.schemaVersion === 4, "El respaldo exportado lleva schemaVersion 4: " + respaldo.schemaVersion)

  // 3. Importarlo no reañade los ejercicios por defecto que faltan, y regenera los informes
  const fichero = path.join(tmp, "respaldo.json")
  fs.writeFileSync(fichero, JSON.stringify(respaldo))
  await click("Importar respaldo")
  await (await page.$(".modal input[type=file]")).uploadFile(fichero)
  await click("Importar"); await sleep(1200)
  const d = await page.evaluate(() => JSON.parse(localStorage.getItem("gymtrack_demo_v1")))
  check(d.ejercicios.length === 1, "No reañade ejercicios por defecto: " + d.ejercicios.map(e => e.nombre).join(", "))
  const inf = await page.evaluate(() => localStorage.getItem("gymtrack_demo_informes_v1") || "")
  check(!inf.includes("INFORME-ANTIGUO") && JSON.parse(inf).some(i => i.mes === mk && i.resumen),
    "Los informes se regeneran al importar (" + mk + ")")
  await click("Progreso"); await sleep(400)

  check(!errores.length, "Sin errores JS " + errores.join("; "))
} catch (e) {
  console.error("ERROR:", e); fallos++
} finally {
  await browser?.close()
  server.kill()
  fs.rmSync(tmp, { recursive: true, force: true })
  console.log(`\n--- Resumen ---\n${total - fallos}/${total} correctos`)
  process.exit(fallos ? 1 : 0)
}
