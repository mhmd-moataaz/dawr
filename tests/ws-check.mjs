/**
 * Realtime gateway check: subscribe over WebSocket, then create a ticket and
 * expect a pushed snapshot within a few seconds.
 * Usage: node tests/ws-check.mjs [wsUrl] [appUrl]
 */
import { WebSocket } from 'ws'

const wsUrl = process.argv[2] ?? 'ws://localhost:4001/ws'
const appUrl = process.argv[3] ?? 'http://localhost:3000'

const ws = new WebSocket(wsUrl)
let snapshots = 0
let afterTicket = false

const timeout = setTimeout(() => {
  console.error('FAIL: no snapshot pushed in time')
  process.exit(1)
}, 15000)

ws.on('open', () => {
  ws.send(JSON.stringify({ type: 'subscribe', branch: 1 }))
})

ws.on('message', async (raw) => {
  const msg = JSON.parse(String(raw))
  if (msg.type !== 'snapshot') return
  snapshots++
  if (snapshots === 1) {
    console.log('PASS  initial snapshot over websocket, services=' + msg.snapshot.services.length)
    const res = await fetch(appUrl + '/api/tickets', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ serviceId: msg.snapshot.services[0].id, source: 'MOBILE', name: 'ws-check' })
    })
    const data = await res.json()
    console.log('      created ' + data.ticket.code)
  } else if (snapshots >= 2) {
    afterTicket = true
    console.log('PASS  change pushed after the ticket was created')
    clearTimeout(timeout)
    ws.close()
    process.exit(afterTicket ? 0 : 1)
  }
})
