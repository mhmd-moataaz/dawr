'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

export type Snapshot = {
  ts: number
  branch: { id: number; name: string; code: string }
  services: {
    id: number
    name: string
    code: string
    waiting: number
    online_counters: number
    avg_service_seconds: number
    eta_minutes: number
  }[]
  counters: {
    id: number
    name: string
    code: string
    status: string
    last_heartbeat_at: string | null
    current: { id: number; code: string; number: number; status: string; priority: number; started_at: string | null } | null
    next: { code: string; number: number; priority: number }[]
  }[]
  queues: Record<string, { code: string; number: number; priority: number; wait_seconds: number; service_id: number }[]>
  recent_calls: { code: string; number: number; counter: string; at: string }[]
  no_shows: { id: number; code: string; number: number; service_id: number }[]
  stats: {
    total: number
    open: number
    done: number
    no_show: number
    avg_wait_seconds: number
    p95_wait_seconds: number
    avg_service_seconds: number
  }
}

export type LiveMode = 'ws' | 'poll' | 'offline'

/**
 * Live branch state. Prefers the WebSocket gateway; falls back to REST polling
 * every 2.5s when the gateway is not configured or the socket drops.
 */
export function useLive(branchId = 1, pollMs = 2500) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [mode, setMode] = useState<LiveMode>('poll')
  const [error, setError] = useState<string | null>(null)
  const wsRef = useRef<WebSocket | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const fetchOnce = useCallback(async () => {
    try {
      const res = await fetch(`/api/snapshot?branch=${branchId}`, { cache: 'no-store' })
      if (!res.ok) throw new Error('snapshot failed')
      setSnapshot((await res.json()) as Snapshot)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'network error')
    }
  }, [branchId])

  const startPolling = useCallback(() => {
    if (pollRef.current) return
    setMode('poll')
    void fetchOnce()
    pollRef.current = setInterval(fetchOnce, pollMs)
  }, [fetchOnce, pollMs])

  useEffect(() => {
    void fetchOnce()
    const url = process.env.NEXT_PUBLIC_WS_URL
    if (!url) {
      startPolling()
      return () => {
        if (pollRef.current) clearInterval(pollRef.current)
        pollRef.current = null
      }
    }
    let closed = false
    try {
      const ws = new WebSocket(url)
      wsRef.current = ws
      ws.onopen = () => {
        setMode('ws')
        ws.send(JSON.stringify({ type: 'subscribe', branch: branchId }))
      }
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data)
          if (msg.type === 'snapshot' && msg.snapshot) setSnapshot(msg.snapshot as Snapshot)
        } catch {}
      }
      ws.onclose = () => {
        if (!closed) startPolling()
      }
      ws.onerror = () => {
        if (!closed) startPolling()
      }
    } catch {
      startPolling()
    }
    return () => {
      closed = true
      if (timerRef.current) clearTimeout(timerRef.current)
      if (pollRef.current) clearInterval(pollRef.current)
      pollRef.current = null
      wsRef.current?.close()
    }
  }, [branchId, fetchOnce, startPolling])

  return { snapshot, mode, error, refresh: fetchOnce }
}

export function fmtDuration(seconds: number) {
  if (!seconds || seconds < 0) return '0 د'
  const m = Math.floor(seconds / 60)
  if (m < 1) return 'أقل من دقيقة'
  if (m < 60) return m + ' دقيقة'
  const h = Math.floor(m / 60)
  return h + ' س ' + (m % 60) + ' د'
}

export function fmtClock(iso: string | null | undefined) {
  if (!iso) return '—'
  return new Date(iso).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })
}
