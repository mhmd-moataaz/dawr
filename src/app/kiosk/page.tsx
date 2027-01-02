'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { useLive } from '@/lib/useLive'
import { TicketNumber } from '@/components/TicketNumber'

type Issued = { code: string; number: number; token: string; service: string }

export default function KioskPage() {
  const { snapshot, mode } = useLive(1)
  const [issued, setIssued] = useState<Issued | null>(null)
  const [busy, setBusy] = useState<number | null>(null)
  const [left, setLeft] = useState(30)
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    if (!issued) return
    setLeft(30)
    const t = setInterval(() => {
      setLeft((v) => {
        if (v <= 1) {
          setIssued(null)
          return 0
        }
        return v - 1
      })
    }, 1000)
    return () => clearInterval(t)
  }, [issued])

  const appUrl = useMemo(() => {
    if (process.env.NEXT_PUBLIC_APP_URL) return process.env.NEXT_PUBLIC_APP_URL
    return typeof window !== 'undefined' ? window.location.origin : ''
  }, [])

  async function take(serviceId: number, serviceName: string) {
    setBusy(serviceId)
    try {
      const res = await fetch('/api/tickets', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ serviceId, source: 'KIOSK' })
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'failed')
      setIssued({ code: data.ticket.code, number: data.ticket.number, token: data.ticket.token, service: serviceName })
    } catch (err) {
      alert(err instanceof Error ? err.message : 'error')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="wide screen">
      <div className="row-between" style={{ padding: '6px 0 18px' }}>
        <div className="brand">
          <span className="brand-mark">د</span>
          <span>
            كشك {snapshot?.branch?.name ?? ''} <span className="dim small mono">KIOSK</span>
          </span>
        </div>
        <div className="row">
          <span className={mode === 'ws' ? 'chip chip-ok' : 'chip'}>
            <span className={mode === 'ws' ? 'dot dot-ok' : 'dot dot-warn'} /> {mode === 'ws' ? 'مباشر' : 'تحديث دوري'}
          </span>
          <span className="mono" style={{ fontSize: 20 }} suppressHydrationWarning>
            {now.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}
          </span>
        </div>
      </div>

      {!issued && (
        <>
          <h1 className="fade-up" style={{ fontSize: 'clamp(26px,3.4vw,42px)', marginBottom: 6 }}>
            اختار الخدمة وخد رقمك
          </h1>
          <p style={{ marginBottom: 26 }}>التذكرة بتطلع هنا، وبتفضل معاك على الموبايل لو مسحت الـQR.</p>
          <div className="grid g2" style={{ gap: 18 }}>
            {(snapshot?.services ?? []).map((s, i) => (
              <button
                key={s.id}
                onClick={() => take(s.id, s.name)}
                disabled={busy !== null}
                className="card card-pad card-hover fade-up"
                style={{
                  textAlign: 'right',
                  cursor: 'pointer',
                  font: 'inherit',
                  color: 'inherit',
                  animationDelay: i * 60 + 'ms',
                  padding: 28
                }}
              >
                <div className="row-between">
                  <span className="ticket-code grad" style={{ fontSize: 40 }}>
                    {s.code}
                  </span>
                  <span className="chip chip-brand">{s.waiting} في الانتظار</span>
                </div>
                <h2 style={{ marginTop: 10, fontSize: 26 }}>{s.name}</h2>
                <div className="row small muted" style={{ marginTop: 10, gap: 16 }}>
                  <span>انتظار متوقع: {s.eta_minutes} دقيقة</span>
                  <span>{s.online_counters} شباك شغال</span>
                </div>
                {busy === s.id && (
                  <div className="small" style={{ marginTop: 10, color: 'var(--brand)' }}>
                    بيطبع التذكرة…
                  </div>
                )}
              </button>
            ))}
          </div>
        </>
      )}

      {issued && (
        <div className="card card-pad pop" style={{ marginTop: 10, textAlign: 'center', padding: '38px 26px' }}>
          <div className="chip chip-ok">تذكرة صالحة · {issued.service}</div>
          <div className="ticket-code" style={{ fontSize: 'clamp(80px,16vw,190px)', margin: '10px 0 4px' }}>
            <TicketNumber code={issued.code} />
          </div>
          <p style={{ fontSize: 18 }}>دورك اتحجز. تابع الشاشة أو امسح الـQR من موبايلك.</p>
          <div className="row" style={{ justifyContent: 'center', marginTop: 22, gap: 26, flexWrap: 'wrap' }}>
            <img
              src={'/api/qr?text=' + encodeURIComponent(appUrl + '/t/' + issued.token)}
              alt="QR"
              width={190}
              height={190}
              style={{ borderRadius: 16, background: '#fff', padding: 8 }}
            />
            <div className="col" style={{ alignItems: 'flex-start', gap: 10, minWidth: 260 }}>
              <div className="small muted">لينك المتابعة</div>
              <div className="mono small" dir="ltr" style={{ wordBreak: 'break-all' }}>
                {appUrl}/t/{issued.token}
              </div>
              <div className="bar" style={{ width: 220, marginTop: 8 }}>
                <i style={{ width: (left / 30) * 100 + '%', transition: 'width 1s linear' }} />
              </div>
              <div className="small dim">هترجع الشاشة لوحدها بعد {left} ثانية</div>
            </div>
          </div>
          <div className="row" style={{ justifyContent: 'center', marginTop: 26 }}>
            <button className="btn" onClick={() => setIssued(null)}>
              تذكرة تانية
            </button>
            <Link className="btn btn-ghost" href="/display">
              شوف الشاشة
            </Link>
          </div>
        </div>
      )}
    </div>
  )
}
