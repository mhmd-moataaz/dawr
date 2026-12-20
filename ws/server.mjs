/**
 * Dawr realtime gateway.
 *
 * Vercel cannot hold a WebSocket open, so the browser talks to this small Node
 * service instead. It keeps one snapshot per branch warm while at least one
 * client is connected, and broadcasts only when the state actually changes.
 *
 * Env:
 *   APP_URL   base URL of the Next.js app (required)
 *   PORT      listen port (default 4001)
 *   POLL_MS   snapshot cadence in ms (default 1200)
 */
import http from 'node:http'
import { WebSocketServer } from 'ws'

const APP_URL = (process.env.APP_URL ?? '').replace(/\/$/, '')
const PORT = Number(process.env.PORT ?? 4001)
const POLL_MS = Number(process.env.POLL_MS ?? 1200)

if (!APP_URL) {
  console.error('APP_URL is required (the Next.js app base URL)')
  process.exit(1)
}

/** @type {Map<number, {snapshot: any, hash: string, at: number}>} */
const cache = new Map()
/** @type {Map<number, Set<import('ws').WebSocket>>} */
const rooms = new Map()

async function loadSnapshot(branch) {
  const res = await fetch(APP_URL + '/api/snapshot?branch=' + branch, {
    headers: { 'accept': 'application/json' },
    cache: 'no-store'
  })
  if (!res.ok) throw new Error('snapshot ' + res.status)
  const json = await res.json()
  // ts changes every call, so hash the payload without it
  const { ts, ...rest } = json
  return { snapshot: json, hash: JSON.stringify(rest) }
}

async function tick() {
  for (const [branch, clients] of rooms) {
    if (!clients.size) continue
    try {
      const { snapshot, hash } = await loadSnapshot(branch)
      const previous = cache.get(branch)
      if (!previous || previous.hash !== hash) {
        cache.set(branch, { snapshot, hash, at: Date.now() })
        const payload = JSON.stringify({ type: 'snapshot', branch, snapshot })
        for (const client of clients) {
          if (client.readyState === 1) client.send(payload)
        }
      }
    } catch (err) {
      console.error('[ws] snapshot failed', branch, err instanceof Error ? err.message : err)
    }
  }
}

const server = http.createServer((req, res) => {
  if (req.url === '/health' || req.url === '/') {
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ ok: true, rooms: rooms.size, clients: [...rooms.values()].reduce((a, s) => a + s.size, 0) }))
    return
  }
  res.writeHead(404)
  res.end()
})

const wss = new WebSocketServer({ server, path: '/ws' })

wss.on('connection', (socket) => {
  /** @type {Set<number>} */
  const joined = new Set()
  socket.send(JSON.stringify({ type: 'hello', app: 'dawr-realtime' }))

  socket.on('message', async (raw) => {
    let msg
    try {
      msg = JSON.parse(String(raw))
    } catch {
      return
    }
    if (msg.type !== 'subscribe') return
    const branch = Number(msg.branch ?? 1)
    if (!rooms.has(branch)) rooms.set(branch, new Set())
    rooms.get(branch).add(socket)
    joined.add(branch)
    try {
      const cached = cache.get(branch)
      const { snapshot } = cached ? { snapshot: cached.snapshot } : await loadSnapshot(branch)
      socket.send(JSON.stringify({ type: 'snapshot', branch, snapshot }))
    } catch (err) {
      console.error('[ws] initial snapshot failed', err instanceof Error ? err.message : err)
    }
  })

  socket.on('close', () => {
    for (const branch of joined) {
      const set = rooms.get(branch)
      if (!set) continue
      set.delete(socket)
      if (!set.size) rooms.delete(branch)
    }
  })
})

setInterval(tick, POLL_MS)

server.listen(PORT, () => {
  console.log('[ws] listening on ' + PORT + ' -> ' + APP_URL)
})
