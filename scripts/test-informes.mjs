/* Test: informes mensuales en Progreso (último año, guardados una vez por mes).
   Uso: npm run build && node scripts/test-informes.mjs */
import puppeteer from 'puppeteer-core'
import { spawn } from 'child_process'
import { fileURLToPath } from 'url'
import fs from 'fs'

const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe"
const executablePath = fs.existsSync(EDGE) ? EDGE : CHROME
const PORT = 4176
const BASE = `http://localhost:${PORT}/?demo=1`
const OUT = process.env.OUT_DIR || "."
const viteBin = fileURLToPath(new URL("../node_modules/vite/bin/vite.js", import.meta.url))
const server = spawn(process.execPath, [viteBin, "preview", "--port", String(PORT), "--strictPort"], { stdio: "ignore" })
const sleep = (ms) => new Promise(r => setTimeout(r, ms))
let fallos = 0, total = 0
const check = (ok, msg) => { total++; console.log((ok ? "✓ " : "✗ ") + msg); if (!ok) fallos++ }

const pad = n => String(n).padStart(2, "0")
const hoy = new Date()
const mesRel = (k, d = 10) => { const x = new Date(hoy.getFullYear(), hoy.getMonth() + k, d); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}` }
const mk = (k) => mesRel(k).slice(0, 7)
const S = (n, peso, reps) => Array.from({ length: n }, () => ({ peso, reps, rpe: 8 }))
const ent = (id, fecha, ejercicios, extra = {}) => ({ id, fecha, nombre: "S" + id, ejercicios, ...extra })
const banca = (n) => ({ ejercicioId: "ex-pressbanca", nombre: "Press de banca", grupo: "pecho", tipo: "fuerza", series: S(n, 80, 8) })
const baile = { ejercicioId: "ex-baile", nombre: "Baile", grupo: "cardio", tipo: "cardio", series: S(1, 75, 1) }
const data = {
  schemaVersion: 4, rutinas: [], records: {},
  ejercicios: [
    { id: "ex-pressbanca", nombre: "Press de banca", grupo: "pecho", tipo: "fuerza", descanso: 150 },
    { id: "ex-baile", nombre: "Baile", grupo: "cardio", tipo: "cardio", tiempoDefecto: 75, descanso: 90 }],
  entrenamientos: [
    ent("a", mesRel(-13), [banca(3)]),
    ent("b", mesRel(-12), [banca(4)]),
    ent("c", mesRel(-6), [banca(5)]),
    ent("d", mesRel(-2), [banca(6)]),
    ent("e", mesRel(-1, 5), [banca(10), baile], { estrellas: [{ tipo: "1RM", nombre: "Press de banca" }] }),
    ent("f", mesRel(-1, 12), [banca(8)]),
    ent("g", mesRel(0, 1), [banca(2)])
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
  await page.evaluate((d) => { localStorage.clear(); localStorage.setItem("gymtrack_demo_v1", JSON.stringify(d)) }, data)
  await page.goto(BASE, { waitUntil: "networkidle0" })
  await sleep(800)

  const guardados = await page.evaluate(() => JSON.parse(localStorage.getItem("gymtrack_demo_informes_v1") || "[]").map(i => i.mes).sort())
  const esperados = [mk(-12), mk(-6), mk(-2), mk(-1)].sort()
  check(JSON.stringify(guardados) === JSON.stringify(esperados), `Informes guardados últimos 12 meses cerrados: ${guardados} (esperado ${esperados})`)

  await page.evaluate(() => [...document.querySelectorAll(".nav-btn")].find(b => b.textContent.includes("Progreso")).click())
  await page.waitForSelector(".informe")
  const chips = await page.$$eval(".informe-meses .btn", bs => bs.map(b => b.textContent))
  check(chips.length === 4, "4 meses en el selector: " + chips.join(", "))

  const kpis = await page.$$eval(".informe .comp-card", cs => Object.fromEntries(cs.map(c => [c.querySelector(".label").textContent, c.querySelector(".value").textContent])))
  check(kpis["Sesiones"] === "2" && kpis["Series"] === "19" && kpis["Volumen (kg)"] === "11.520" && kpis["Cardio (min)"] === "75" && kpis["Sesiones con baile"] === "1" && kpis["Récords ⭐"] === "1",
    "KPIs del último mes: " + JSON.stringify(kpis))
  const obj = await page.$$eval(".obj-row", rs => rs.map(r => r.textContent))
  check(obj.some(t => t.includes("Pecho")), "Tabla de objetivo semanal: " + obj.find(t => t.includes("Pecho")))
  check(await page.$(".informe svg") !== null, "Heptágono de series por parte en el informe")
  await page.screenshot({ path: `${OUT}/informe.png`, fullPage: true })

  // Una vez al mes: recargar no regenera (misma fecha de guardado)
  const antes = await page.evaluate(() => JSON.parse(localStorage.getItem("gymtrack_demo_informes_v1")).map(i => i.generado).join())
  await page.reload({ waitUntil: "networkidle0" })
  await sleep(800)
  const despues = await page.evaluate(() => JSON.parse(localStorage.getItem("gymtrack_demo_informes_v1")).map(i => i.generado).join())
  check(antes === despues, "Recargar no vuelve a generar informes ya guardados")

  // Regenerar
  await page.evaluate(() => [...document.querySelectorAll(".nav-btn")].find(b => b.textContent.includes("Progreso")).click())
  await page.waitForSelector(".informe")
  await page.evaluate(() => [...document.querySelectorAll("button")].find(b => b.textContent.includes("Regenerar")).click())
  await sleep(600)
  const regen = await page.evaluate(() => JSON.parse(localStorage.getItem("gymtrack_demo_informes_v1")).map(i => i.generado).join())
  check(regen !== despues, "Regenerar actualiza el informe guardado")

  check(!errores.length, "Sin errores JS " + errores.join("; "))
  await browser.close()
} catch (e) {
  console.error("ERROR:", e); fallos++
} finally {
  server.kill()
  console.log(`\n--- Resumen ---\n${total - fallos}/${total} correctos`)
  process.exit(fallos ? 1 : 0)
}
