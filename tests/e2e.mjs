/**
 * End to end flow: ticket -> call -> serve -> done, heartbeat outage requeue,
 * priority + aging order, transfer. Usage: node tests/e2e.mjs [baseUrl]
 */
const base = process.argv[2] ?? 'http://localhost:3000'
const cronSecret = process.env.CRON_SECRET ?? ''
let cookie = ''

async function api(path, options = {}) {
  const res = await fetch(base + path, {
    ...options,
    headers: {
      'content-type': 'application/json',
      ...(cookie ? { cookie } : {}),
      ...(options.headers ?? {})
    }
  })
  const setCookie = res.headers.get('set-cookie')
  if (setCookie) cookie = setCookie.split(';')[0]
  let body = null
  try {
    body = await res.json()
  } catch {}
  return { status: res.status, body }
}

function check(name, cond, extra) {
  if (cond) {
    console.log('  PASS  ' + name)
  } else {
    console.log('  FAIL  ' + name, extra ?? '')
    process.exitCode = 1
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

console.log('1. login as employee')
const login = await api('/api/auth/login', {
  method: 'POST',
  body: JSON.stringify({ email: 'employee@dawr.app', password: 'Dawr12345' })
})
check('login ok', login.status === 200 && login.body?.role === 'EMPLOYEE', login)

console.log('2. pick counter 1')
const me = await api('/api/console/me')
const counter = me.body?.counters?.find((c) => c.code === 'C1')
check('counter found', !!counter, me.body)
const counterId = counter.id

console.log('3. heartbeat + online')
const beat = await api('/api/console/heartbeat', { method: 'POST', body: JSON.stringify({ counterId }) })
check('heartbeat ok', beat.status === 200, beat.body)

console.log('4. create a ticket from the kiosk')
const serviceId = me.body.services.find((s) => s.code === 'A').id
const created = await api('/api/tickets', {
  method: 'POST',
  body: JSON.stringify({ serviceId, source: 'KIOSK', name: 'tester' })
})
check('ticket created', created.status === 201 && created.body?.ticket?.code?.startsWith('A-'), created.body)
const ticket = created.body.ticket

console.log('5. call next, start, complete')
const call = await api('/api/console/action', { method: 'POST', body: JSON.stringify({ action: 'call_next', counterId }) })
check('called a ticket', call.status === 200 && call.body?.ticket, call.body)
const called = call.body.ticket
const started = await api('/api/console/action', {
  method: 'POST',
  body: JSON.stringify({ action: 'start', counterId, ticketId: called.id })
})
check('service started', started.status === 200 && started.body?.ticket?.status === 'SERVING', started.body)
const done = await api('/api/console/action', {
  method: 'POST',
  body: JSON.stringify({ action: 'complete', counterId, ticketId: called.id })
})
check('service completed', done.status === 200 && done.body?.ticket?.status === 'DONE', done.body)

console.log('6. status page sees the ticket')
const view = await api('/api/tickets/' + ticket.token)
check('ticket view ok', view.status === 200 && view.body.ticket.code === ticket.code, view.body)

console.log('7. heartbeat outage: ticket goes back to the queue exactly once')
const second = await api('/api/tickets', { method: 'POST', body: JSON.stringify({ serviceId, source: 'MOBILE' }) })
const call2 = await api('/api/console/action', { method: 'POST', body: JSON.stringify({ action: 'call_next', counterId }) })
check('second ticket called', call2.status === 200 && !!call2.body?.ticket, call2.body)
const liveTicket = call2.body.ticket
console.log('   waiting 30s without heartbeats…')
await sleep(30000)
const sweep1 = await api('/api/cron/sweep', {
  method: 'POST',
  headers: cronSecret ? { authorization: 'Bearer ' + cronSecret } : {}
})
const sweep2 = await api('/api/cron/sweep', {
  method: 'POST',
  headers: cronSecret ? { authorization: 'Bearer ' + cronSecret } : {}
})
check('sweep ran', sweep1.status === 200, sweep1.body)
const requeued = (sweep1.body?.requeued ?? []).filter((r) => r.id === liveTicket.id)
check('ticket requeued once', requeued.length === 1, sweep1.body)
check('second sweep is a no-op', (sweep2.body?.requeued ?? []).length === 0, sweep2.body)
const snapshot = await api('/api/snapshot?branch=1')
const inQueue = (snapshot.body.queues[String(serviceId)] ?? []).filter((t) => t.code === liveTicket.code)
check('ticket is back in the waiting list', inQueue.length === 1, snapshot.body.queues)

console.log('8. priority + aging order')
const urgent = await api('/api/tickets', {
  method: 'POST',
  body: JSON.stringify({ serviceId, source: 'MOBILE', priority: 40, priorityReason: 'urgent' })
})
check('urgent ticket created', urgent.status === 201, urgent.body)
const beat2 = await api('/api/console/heartbeat', { method: 'POST', body: JSON.stringify({ counterId }) })
void beat2
const before = await api('/api/snapshot?branch=1')
const pool = []
for (const id of counter.service_ids) {
  for (const t of before.body.queues[String(id)] ?? []) pool.push({ ...t })
}
const ranked = pool
  .map((t) => ({ ...t, score: t.priority + Math.min(60, Math.floor(t.wait_seconds / 300) * 10) }))
  .sort((a, b) => (b.score !== a.score ? b.score - a.score : b.wait_seconds - a.wait_seconds))
const expectedCode = ranked[0]?.code
const call3 = await api('/api/console/action', { method: 'POST', body: JSON.stringify({ action: 'call_next', counterId }) })
check('engine calls the highest score (priority + aging)', call3.body?.ticket?.code === expectedCode, {
  expected: expectedCode,
  got: call3.body?.ticket?.code,
  ranked: ranked.slice(0, 3)
})

console.log('9. transfer to another service')
const other = me.body.services.find((s) => s.code === 'D')
const transfer = await api('/api/console/action', {
  method: 'POST',
  body: JSON.stringify({ action: 'transfer', counterId, ticketId: call3.body.ticket.id, toServiceId: other.id })
})
check('transfer created a linked ticket', transfer.status === 200 && transfer.body?.ticket?.code?.startsWith('D-'), transfer.body)

console.log(process.exitCode ? 'E2E FAILED' : 'E2E PASSED')
