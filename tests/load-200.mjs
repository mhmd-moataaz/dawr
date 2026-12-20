/**
 * Load test: fire N concurrent ticket requests and prove zero duplicate numbers.
 * Usage: node tests/load-200.mjs [baseUrl] [serviceId] [concurrency]
 */
const base = process.argv[2] ?? 'http://localhost:3000'
const serviceId = Number(process.argv[3] ?? 1)
const N = Number(process.argv[4] ?? 200)

function pct(values, p) {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))
  return Math.round(sorted[idx] * 100) / 100
}

const started = Date.now()
const latencies = []
const codes = []
const numbers = []
let errors = 0
let errorSample = null

const tasks = Array.from({ length: N }, (_, i) =>
  (async () => {
    const t0 = performance.now()
    try {
      const res = await fetch(base + '/api/tickets', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ serviceId, source: 'MOBILE', name: 'load-' + i })
      })
      const data = await res.json()
      latencies.push(performance.now() - t0)
      if (!res.ok) {
        errors++
        errorSample = errorSample ?? data
        return
      }
      codes.push(data.ticket.code)
      numbers.push(data.ticket.number)
    } catch (err) {
      errors++
      errorSample = errorSample ?? String(err)
    }
  })()
)

await Promise.all(tasks)

const uniqueCodes = new Set(codes).size
const uniqueNumbers = new Set(numbers).size
const summary = {
  target: base,
  serviceId,
  requests: N,
  ok: codes.length,
  errors,
  errorSample,
  uniqueCodes,
  uniqueNumbers,
  duplicates: codes.length - uniqueCodes,
  wallMs: Date.now() - started,
  p50Ms: pct(latencies, 50),
  p95Ms: pct(latencies, 95),
  p99Ms: pct(latencies, 99),
  maxMs: Math.round(Math.max(0, ...latencies) * 100) / 100
}
console.log(JSON.stringify(summary, null, 2))
if (summary.duplicates > 0 || summary.uniqueNumbers !== summary.ok) {
  console.error('FAIL: duplicate ticket numbers detected')
  process.exit(1)
}
if (errors > 0) {
  console.error('FAIL: ' + errors + ' requests failed')
  process.exit(1)
}
console.log('PASS: ' + N + ' concurrent requests, 0 duplicate numbers')
