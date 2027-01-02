'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Shell } from '@/components/Shell'
import { fmtClock, useLive } from '@/lib/useLive'
import { AnimatePresence, motion } from 'motion/react'
import { spring } from '@/lib/motion'
import { TicketNumber } from '@/components/TicketNumber'

type Counter = { id: number; name: string; code: string; status: string; service_ids: number[] }

export default function ConsolePage() {
  const { snapshot, mode } = useLive(1)
  const [me, setMe] = useState<any>(null)
  const [counterId, setCounterId] = useState<number | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [beat, setBeat] = useState<number>(0)
  const beatRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const loadMe = useCallback(async () => {
    const res = await fetch('/api/console/me', { cache: 'no-store' })
    if (res.status === 401 || res.status === 403) {
      setMe({ user: null })
      return
    }
    const data = await res.json()
    setMe(data)
    if (!counterId && data.counters?.length) setCounterId(data.counters[0].id)
  }, [counterId])

  useEffect(() => {
    void loadMe()
  }, [loadMe])

  const counter: Counter | undefined = me?.counters?.find((c: Counter) => c.id === counterId)
  const liveCounter = snapshot?.counters.find((c) => c.id === counterId)

  const act = useCallback(
    async (action: string, extra: Record<string, unknown> = {}) => {
      if (!counterId) return
      setBusy(action)
      try {
        const res = await fetch('/api/console/action', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ action, counterId, ...extra })
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error ?? 'failed')
        setToast(
          action === 'call_next'
            ? data.ticket
              ? 'تم نداء ' + data.ticket.code
              : 'الطابور فاضي'
            : 'تم'
        )
        setTimeout(() => setToast(null), 2600)
      } catch (err) {
        setToast(err instanceof Error ? err.message : 'error')
        setTimeout(() => setToast(null), 3200)
      } finally {
        setBusy(null)
      }
    },
    [counterId]
  )

  useEffect(() => {
    if (!counterId) return
    const send = async () => {
      try {
        const res = await fetch('/api/console/heartbeat', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ counterId })
        })
        if (res.ok) setBeat(Date.now())
      } catch {}
    }
    void send()
    beatRef.current = setInterval(send, 5000)
    return () => {
      if (beatRef.current) clearInterval(beatRef.current)
      beatRef.current = null
    }
  }, [counterId])

  if (me && !me.user) {
    return (
      <Shell>
        <div className="card card-pad" style={{ maxWidth: 460, margin: '60px auto', textAlign: 'center' }}>
          <h2>محتاج تسجل دخول</h2>
          <p style={{ marginTop: 8 }}>الكونسول للموظفين بس.</p>
          <Link className="btn btn-primary" href="/login" style={{ marginTop: 16 }}>
            دخول
          </Link>
        </div>
      </Shell>
    )
  }

  const current = liveCounter?.current
  const serviceName = (id: number) => snapshot?.services.find((s) => s.id === id)?.name ?? ''
  const myServices = me?.services?.filter((s: any) => counter?.service_ids?.includes(s.id)) ?? []
  const waitingHere = (snapshot?.queues ?? {}) as Record<string, { code: string; number: number; priority: number; wait_seconds: number }[]>
  type QueueItem = { code: string; number: number; priority: number; wait_seconds: number; service: string }
  const queue: QueueItem[] = myServices.flatMap((s: any) =>
    (waitingHere[String(s.id)] ?? []).map((t) => ({ ...t, service: s.name }))
  )
  queue.sort((a, b) => (a.wait_seconds < b.wait_seconds ? 1 : -1))

  return (
    <Shell>
      <div className="row-between" style={{ marginBottom: 16, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 30 }}>كونسول الموظف</h1>
          <p className="small" style={{ marginTop: 4 }}>
            {me?.user?.name} · {me?.user?.role}
          </p>
        </div>
        <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
          <select
            value={counterId ?? ''}
            onChange={(e) => setCounterId(Number(e.target.value))}
            style={{ width: 'auto', appearance: 'none' }}
          >
            {(me?.counters ?? []).map((c: Counter) => (
              <option key={c.id} value={c.id} style={{ background: '#0b1020' }}>
                {c.name} ({c.code})
              </option>
            ))}
          </select>
          <span className={mode === 'ws' ? 'chip chip-ok' : 'chip'}>
            <span className={mode === 'ws' ? 'dot dot-ok' : 'dot dot-warn'} /> {mode === 'ws' ? 'مباشر' : 'Polling'}
          </span>
          <span className="chip chip-ok">
            <span className="dot dot-ok" /> heartbeat {beat ? 'الآن' : '—'}
          </span>
        </div>
      </div>

      <div className="grid g3" style={{ alignItems: 'start' }}>
        <div className="card card-pad" style={{ gridColumn: 'span 2' }}>
          <div className="row-between">
            <span className="chip chip-brand">{counter?.name ?? '—'}</span>
            <span className={liveCounter?.status === 'ONLINE' ? 'chip chip-ok' : liveCounter?.status === 'PAUSED' ? 'chip chip-warn' : 'chip'}>
              {liveCounter?.status === 'ONLINE' ? 'شغال' : liveCounter?.status === 'PAUSED' ? 'موقوف' : 'مفصول'}
            </span>
          </div>

          <div className="center" style={{ padding: '26px 0 10px' }}>
            <div className="small muted">التذكرة الحالية</div>
            <div className="ticket-code" style={{ fontSize: 'clamp(64px,10vw,120px)', color: current ? 'var(--brand)' : 'rgba(255,255,255,0.15)' }}>
              {current ? (
                <TicketNumber code={current.code} />
              ) : (
                '—'
              )}
            </div>
            <div className="small muted">
              {current ? (current.status === 'SERVING' ? 'جاري الخدمة' : 'تم النداء — مستني يبدأ') : 'مفيش تذكرة مفتوحة'}
            </div>
          </div>

          <div className="row" style={{ flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginTop: 10 }}>
            <button className="btn btn-primary btn-lg" disabled={busy !== null} onClick={() => act('call_next')}>
              نداء التالي
            </button>
            <button
              className="btn"
              disabled={busy !== null || !current || current.status !== 'CALLED'}
              onClick={() => act('start', { ticketId: current!.id })}
            >
              بدء الخدمة
            </button>
            <button
              className="btn btn-accent"
              disabled={busy !== null || !current}
              onClick={() => act('complete', { ticketId: current!.id })}
            >
              إنهاء الخدمة
            </button>
            <button
              className="btn btn-danger"
              disabled={busy !== null || !current}
              onClick={() => act('no_show', { ticketId: current!.id })}
            >
              لم يحضر
            </button>
            <button
              className="btn"
              disabled={busy !== null || !current}
              onClick={() => act('recall', { ticketId: current!.id })}
            >
              إعادة نداء
            </button>
            {current && myServices.length > 1 && (
              <select
                style={{ width: 'auto', appearance: 'none' }}
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) act('transfer', { ticketId: current.id, toServiceId: Number(e.target.value) })
                }}
              >
                <option value="" style={{ background: '#0b1020' }}>
                  تحويل لخدمة…
                </option>
                {myServices
                  .filter((s: any) => s.id !== current.id)
                  .map((s: any) => (
                    <option key={s.id} value={s.id} style={{ background: '#0b1020' }}>
                      {s.name}
                    </option>
                  ))}
              </select>
            )}
          </div>

          <div className="row" style={{ justifyContent: 'center', gap: 10, marginTop: 18 }}>
            <button className="btn btn-sm" disabled={busy !== null} onClick={() => act('pause')}>
              إيقاف مؤقت
            </button>
            <button className="btn btn-sm" disabled={busy !== null} onClick={() => act('resume')}>
              رجوع للخدمة
            </button>
            <button className="btn btn-sm btn-danger" disabled={busy !== null} onClick={() => act('offline')}>
              فصل الشباك
            </button>
          </div>

          {toast && <div className="chip chip-ok" style={{ marginTop: 14 }}>{toast}</div>}
        </div>

        <div className="col">
          <div className="card card-pad">
            <h3>الطابور</h3>
            <div className="small dim" style={{ marginBottom: 10 }}>
              {queue.length} تذكرة في انتظار خدماتك
            </div>
            <div className="scroll" style={{ maxHeight: 340 }}>
              <AnimatePresence initial={false}>
              {queue.slice(0, 12).map((t, i) => (
                <motion.div
                  key={t.code}
                  layout
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 12 }}
                  transition={spring}
                  className="list-row"
                >
                  <span className="row" style={{ gap: 8 }}>
                    <span className="dim mono small">{i + 1}</span>
                    <span className="mono">{t.code}</span>
                    {t.priority > 0 && <span className="chip chip-warn small">أولوية</span>}
                  </span>
                  <span className="small dim">{Math.floor(t.wait_seconds / 60)} د</span>
                </motion.div>
              ))}
              </AnimatePresence>
              {!queue.length && <p className="small">الطابور فاضي.</p>}
            </div>
          </div>

          <div className="card card-pad">
            <h3>غياب اليوم</h3>
            <div className="scroll" style={{ maxHeight: 200, marginTop: 10 }}>
              {(snapshot?.no_shows ?? []).map((t) => (
                <div key={t.id} className="list-row">
                  <span className="mono small">{t.code}</span>
                  <button className="btn btn-sm" onClick={() => act('recall', { ticketId: t.id, toQueue: true })}>
                    رجّعه للطابور
                  </button>
                </div>
              ))}
              {!(snapshot?.no_shows ?? []).length && <p className="small">مفيش غياب.</p>}
            </div>
          </div>

          <div className="card card-pad">
            <h3>آخر نداءات</h3>
            <div style={{ marginTop: 10 }}>
              {(snapshot?.recent_calls ?? []).map((c, i) => (
                <div key={i} className="row-between small" style={{ padding: '6px 0' }}>
                  <span className="mono">{c.code}</span>
                  <span className="dim">{c.counter}</span>
                  <span className="mono dim">{fmtClock(c.at)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </Shell>
  )
}
