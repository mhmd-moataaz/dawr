'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { Shell } from '@/components/Shell'
import { fmtClock, fmtDuration } from '@/lib/useLive'
import { TicketNumber } from '@/components/TicketNumber'

const STATUS: Record<string, { label: string; chip: string; hint: string }> = {
  WAITING: { label: 'في الانتظار', chip: 'chip', hint: 'خليك قريب، هناديك على الشاشة.' },
  CALLED: { label: 'تم النداء', chip: 'chip chip-brand', hint: 'روح للشباك دلوقتي.' },
  SERVING: { label: 'جاري الخدمة', chip: 'chip chip-ok', hint: 'الشباك بيخدمك دلوقتي.' },
  DONE: { label: 'خلصت', chip: 'chip chip-ok', hint: 'شكراً، يوم سعيد.' },
  NO_SHOW: { label: 'فاتك الدور', chip: 'chip chip-bad', hint: 'كلّم الموظف لو لسه محتاج الخدمة.' },
  TRANSFERRED: { label: 'اتحوّلت', chip: 'chip chip-warn', hint: 'اتعملت لك تذكرة في الخدمة الجديدة.' },
  CANCELLED: { label: 'ملغية', chip: 'chip chip-bad', hint: 'التذكرة ملغية.' }
}

export default function TicketPage() {
  const params = useParams<{ token: string }>()
  const token = params?.token
  const [view, setView] = useState<any>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!token) return
    let alive = true
    async function load() {
      try {
        const res = await fetch('/api/tickets/' + token, { cache: 'no-store' })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error ?? 'not found')
        if (alive) setView(data)
      } catch (err) {
        if (alive) setError(err instanceof Error ? err.message : 'error')
      }
    }
    void load()
    const t = setInterval(() => {
      void load()
      setTick((v) => v + 1)
    }, 2500)
    return () => {
      alive = false
      clearInterval(t)
    }
  }, [token])

  const link = useMemo(() => {
    const base = process.env.NEXT_PUBLIC_APP_URL ?? (typeof window !== 'undefined' ? window.location.origin : '')
    return base + '/t/' + token
  }, [token])

  if (error) {
    return (
      <Shell>
        <div className="card card-pad" style={{ margin: '60px auto', maxWidth: 460, textAlign: 'center' }}>
          <h2>التذكرة مش موجودة</h2>
          <p style={{ marginTop: 8 }}>اتأكد من اللينك أو خد تذكرة جديدة من الكشك.</p>
          <Link className="btn btn-primary" href="/kiosk" style={{ marginTop: 18 }}>
            الكشك
          </Link>
        </div>
      </Shell>
    )
  }

  if (!view) {
    return (
      <Shell>
        <p style={{ padding: 40 }}>جاري التحميل…</p>
      </Shell>
    )
  }

  const t = view.ticket
  const st = STATUS[t.status] ?? STATUS.WAITING
  const near = t.status === 'WAITING' && view.position > 0 && view.position <= 2

  return (
    <Shell>
      <div className="grid g2" style={{ alignItems: 'start', marginTop: 10 }}>
        <div className={'card card-pad' + (t.status === 'CALLED' ? ' called flash' : '')}>
          <div className="row-between">
            <span className={st.chip}>{st.label}</span>
            <span className="small dim">{view.branch.name}</span>
          </div>
          <div className="center" style={{ marginTop: 22 }}>
            <div className="ticket-code grad" style={{ fontSize: 'clamp(72px,12vw,120px)' }}>
              <TicketNumber code={t.code} />
            </div>
            <div className="muted" style={{ marginTop: 6 }}>
              {view.service.name}
            </div>
          </div>
          <p className="center" style={{ marginTop: 16 }}>{st.hint}</p>

          {t.status === 'WAITING' && (
            <div className="grid g2" style={{ marginTop: 22 }}>
              <div className="card kpi">
                <span className="l">قدامك</span>
                <span className="v">{view.position}</span>
              </div>
              <div className="card kpi">
                <span className="l">الانتظار المتوقع</span>
                <span className="v">{view.eta_minutes} د</span>
              </div>
            </div>
          )}

          {(t.status === 'CALLED' || t.status === 'SERVING') && (
            <div className="card kpi" style={{ marginTop: 22 }}>
              <span className="l">الشباك</span>
              <span className="v" style={{ fontSize: 26 }}>
                {view.counter ?? '—'}
              </span>
            </div>
          )}

          {near && (
            <div className="chip chip-warn" style={{ marginTop: 16 }}>
              دورك قرب — خليك جنب الشاشة
            </div>
          )}
        </div>

        <div className="col">
          <div className="card card-pad">
            <h3>مسار التذكرة</h3>
            <div style={{ marginTop: 14 }}>
              <div className="list-row">
                <span className="small muted">اتصدرت</span>
                <span className="mono small">{fmtClock(t.created_at)}</span>
              </div>
              <div className="list-row">
                <span className="small muted">تم النداء</span>
                <span className="mono small">{fmtClock(t.called_at)}</span>
              </div>
              <div className="list-row">
                <span className="small muted">بدأت الخدمة</span>
                <span className="mono small">{fmtClock(t.started_at)}</span>
              </div>
              <div className="list-row">
                <span className="small muted">خلصت</span>
                <span className="mono small">{fmtClock(t.ended_at)}</span>
              </div>
              {t.wait_seconds != null && (
                <div className="list-row">
                  <span className="small muted">مدة الانتظار الفعلية</span>
                  <span className="mono small">{fmtDuration(t.wait_seconds)}</span>
                </div>
              )}
              {t.recall_count > 0 && (
                <div className="list-row">
                  <span className="small muted">مرات إعادة النداء</span>
                  <span className="mono small">{t.recall_count}</span>
                </div>
              )}
            </div>
          </div>

          <div className="card card-pad center">
            <img
              src={'/api/qr?text=' + encodeURIComponent(link)}
              alt="QR"
              width={150}
              height={150}
              style={{ borderRadius: 12, background: '#fff', padding: 6 }}
            />
            <p className="small" style={{ marginTop: 10 }}>
              امسح الكود من أي موبايل تاني تفتح نفس التذكرة.
            </p>
            <div className="mono small dim" dir="ltr" style={{ wordBreak: 'break-all' }}>
              {link}
            </div>
          </div>
          <div className="small dim center">آخر تحديث: {new Date().toLocaleTimeString('ar-EG')}</div>
        </div>
      </div>
    </Shell>
  )
}
