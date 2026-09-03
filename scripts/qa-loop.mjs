/* qa-loop.mjs — Batería completa de tests + build check
   Ejecuta: node scripts/qa-loop.mjs
   Loop infinito con intervalo configurable (default 15 min). */
import { execSync } from 'child_process'
import { spawn } from 'child_process'
import { fileURLToPath } from 'url'
import fs from 'fs'

const INTERVAL_MS = parseInt(process.env.QA_INTERVAL || "900000") // 15 min default
const PORT_BASE = 4200
const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"

const TESTS = [
  { name: "smoke", script: "smoke.mjs", expect: 22 },
  { name: "rutina", script: "test-rutina.mjs", expect: 12 },
  { name: "reorder", script: "test-reorder.mjs", expect: 9 },
  { name: "reorder-drag", script: "test-reorder-drag.mjs", expect: 9 },
  { name: "novice", script: "novice.mjs", expect: 14 },
  { name: "calendar+suggestion", script: "test-calendar-suggestion.mjs", expect: 11 },
]

const results = []

function ts() {
  return new Date().toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
}

function runTest(test, portOffset) {
  const scriptPath = fileURLToPath(new URL(test.script, import.meta.url))
  if (!fs.existsSync(scriptPath)) {
    return { name: test.name, ok: false, passed: 0, expected: test.expect, error: `Script no encontrado: ${test.script}` }
  }
  try {
    const output = execSync(`node "${scriptPath}"`, {
      timeout: 120000,
      encoding: "utf-8",
      stdio: ["pipe", "pipe", "pipe"],
      env: { ...process.env, PUPPETEER_EXECUTABLE_PATH: fs.existsSync(EDGE) ? EDGE : CHROME }
    })
    const match = output.match(/(\d+)\/(\d+) correctos/)
    const passed = match ? parseInt(match[1]) : 0
    const total = match ? parseInt(match[2]) : 0
    const ok = passed === test.expect && total === test.expect
    return { name: test.name, ok, passed, expected: test.expect, total }
  } catch (e) {
    const output = (e.stdout || "") + (e.stderr || "")
    const match = output.match(/(\d+)\/(\d+) correctos/)
    const passed = match ? parseInt(match[1]) : 0
    return { name: test.name, ok: false, passed, expected: test.expect, total: 0, error: e.message?.slice(0, 120) }
  }
}

function runBuild() {
  try {
    execSync("npm run build", { timeout: 60000, encoding: "utf-8", stdio: ["pipe", "pipe", "pipe"] })
    return { ok: true }
  } catch (e) {
    return { ok: false, error: (e.stderr || e.message || "").slice(0, 200) }
  }
}

function runLint() {
  try {
    const out = execSync("npx oxlint src/", { timeout: 30000, encoding: "utf-8", stdio: ["pipe", "pipe", "pipe"] })
    const errors = (out.match(/error/gi) || []).length
    return { ok: errors === 0, errors, output: out.slice(0, 200) }
  } catch {
    return { ok: true, note: "oxlint no disponible" }
  }
}

async function runRound(roundNum) {
  console.log(`\n${"=".repeat(60)}`)
  console.log(`[${ts()}] RONDA ${roundNum} — Inicio`)
  console.log(`${"=".repeat(60)}`)

  // 1. Build check
  console.log("\n📦 Build check...")
  const build = runBuild()
  console.log(`  ${build.ok ? "✓" : "✗"} Build ${build.ok ? "OK" : "FALLÓ"}${build.error ? ": " + build.error : ""}`)

  // 2. Run all tests
  console.log("\n🧪 Tests:")
  const roundResults = []
  for (let i = 0; i < TESTS.length; i++) {
    const t = TESTS[i]
    process.stdout.write(`  ${t.name}... `)
    const r = runTest(t, i)
    roundResults.push(r)
    console.log(`${r.ok ? "✓" : "✗"} ${r.passed}/${r.expected}${r.error ? " — " + r.error : ""}`)
    // Small delay between tests to avoid port conflicts
    await new Promise(r => setTimeout(r, 1000))
  }

  const allPass = roundResults.every(r => r.ok) && build.ok
  const totalPassed = roundResults.reduce((a, r) => a + r.passed, 0)
  const totalExpected = roundResults.reduce((a, r) => a + r.expected, 0)

  console.log(`\n${allPass ? "✅" : "❌"} Resultado: ${totalPassed}/${totalExpected} tests, build ${build.ok ? "OK" : "FAIL"}`)

  results.push({
    round: roundNum,
    time: ts(),
    allPass,
    tests: roundResults,
    build: build.ok
  })

  // Keep only last 20 rounds
  if (results.length > 20) results.shift()

  return allPass
}

async function main() {
  console.log(`🔧 GymTrack QA Loop — intervalo: ${INTERVAL_MS / 1000}s`)
  console.log(`   Tests: ${TESTS.map(t => t.name).join(", ")}`)
  console.log(`   Ctrl+C para detener\n`)

  let round = 1
  while (true) {
    const ok = await runRound(round)

    if (!ok) {
      console.log(`\n⚠️  Tests fallaron en ronda ${round}. Revisa los logs arriba.`)
    }

    round++
    console.log(`\n⏳ Próxima ronda en ${INTERVAL_MS / 60000} minutos...`)
    await new Promise(r => setTimeout(r, INTERVAL_MS))
  }
}

main().catch(e => {
  console.error("QA Loop error:", e)
  process.exit(1)
})
