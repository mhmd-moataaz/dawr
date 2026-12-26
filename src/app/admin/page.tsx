'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Shell } from '@/components/Shell'
import { fmtDuration } from '@/lib/useLive'

export default function AdminPage() {
  const [data, setData] = useState<any>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    async function load() {
      const res = await fetch('/api/admin/stats?branch=1', { cache: 'no-store' })
      if (!alive) return
      if (res.status === 401 || res.status === 403) {
        setError('auth')
        return
      }
      const json = await res.json()
      setData(json)
    }
    void load()
    const t = setInterval(load, 5000)
    return () => {
      alive = false
      clearInterval(t)
    }
  }, [])

  if (error === 'auth') {
    return (
      <Shell>
        <div className="card card-pad" style={{ maxWidth: 460, margin: '60px auto', textAlign: 'center' }}>
          <h2>لوحة الإدارة للمدراء</h2>
          <p style={{ marginTop: 8 }}>سجل دخول بحساب مدير فرع أو أدمن.</p>
          <Link className="btn btn-primary" href="/login" style={{ marginTop: 16 }}>
            دخول
          </Link>
        </div>
      </Shell>
    )
  }

  const today = data?.today
  const hourly: { hour: number; n: number }[] = data?.hourly ?? []
  const maxHour = Math.max(1, ...hourly.map((h) => h.n))

  return (
    <Shell>
      <div className="row-between" style={{ marginBottom: 16 }}>
        <div>
          <h1 style={{ fontSize: 30 }}>لوحة الفرع</h1>
          <p className="small" style={{ marginTop: 4 }}>
            كل الأرقام لليوم الحالي — بتتحدث كل ٥ ثواني
          </p>
        </div>
        <Link className="btn btn-sm" href="/display">
          افتح شاشة العرض
        </Link>
      </div>

      <div className="grid g4">
        <div className="card kpi">
          <span className="l">تذاكر النهاردة</span>
          <span className="v">{today?.total ?? '—'}</span>
        </div>
        <div className="card kpi">
          <span className="l">اتخدم</span>
          <span className="v">{today?.done ?? '—'}</span>
        </div>
        <div className="card kpi">
          <span className="l">متوسط الانتظار</span>
          <span className="v">{today ? fmtDuration(today.avg_wait_seconds) : '—'}</span>
        </div>
        <div className="card kpi">
          <span className="l">p95 انتظار</span>
          <span className="v">{today ? fmtDuration(today.p95_wait_seconds) : '—'}</span>
        </div>
      </div>

      <div className="grid g2" style={{ marginTop: 16, alignItems: 'start' }}>
        <div className="card card-pad">
          <h3>توزيع الساعات</h3>
          <div className="row" style={{ alignItems: 'flex-end', gap: 8, height: 180, marginTop: 16 }}>
            {Array.from({ length: 24 }).map((_, h) => {
              const n = hourly.find((x) => x.hour === h)?.n ?? 0
              return (
                <div key={h} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                  <div
                    title={n + ' تذكرة'}
                    style={{
                      width: '100%',
                      height: Math.max(3, (n / maxHour) * 130),
                      borderRadius: 6,
                      background: n ? 'linear-gradient(180deg, var(--brand), var(--brand-2))' : 'rgba(255,255,255,0.07)'
                    }}
                  />
                  <span className="dim" style={{ fontSize: 9 }}>
                    {h}
                  </span>
                </div>
              )
            })}
          </div>
        </div>

        <div className="card card-pad">
          <h3>حسب الخدمة</h3>
          <table className="table" style={{ marginTop: 10 }}>
            <thead>
              <tr>
                <th>الخدمة</th>
                <th>تذاكر</th>
                <th>متوسط انتظار</th>
                <th>p95</th>
                <th>غياب</th>
              </tr>
            </thead>
            <tbody>
              {(data?.perService ?? []).map((s: any) => (
                <tr key={s.id}>
                  <td>
                    <span className="mono dim">{s.code}</span> {s.name}
                  </td>
                  <td className="mono">{s.total}</td>
                  <td className="mono">{fmtDuration(s.avg_wait)}</td>
                  <td className="mono">{fmtDuration(s.p95_wait)}</td>
                  <td className="mono">{s.no_show}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid g2" style={{ marginTop: 16, alignItems: 'start' }}>
        <div className="card card-pad">
          <h3>الشبابيك</h3>
          <div style={{ marginTop: 10 }}>
            {(data?.counters ?? []).map((c: any) => (
              <div key={c.id} className="list-row">
                <span>
                  <span className="mono dim">{c.code}</span> {c.name}
                </span>
                <span className="row small">
                  <span className={c.status === 'ONLINE' ? 'chip chip-ok' : 'chip'}>{c.status}</span>
                  <span className="dim">خدم {c.served}</span>
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="card card-pad">
          <h3>آخر التذاكر</h3>
          <table className="table" style={{ marginTop: 10 }}>
            <thead>
              <tr>
                <th>التذكرة</th>
                <th>الخدمة</th>
                <th>الحالة</th>
                <th>انتظار</th>
                <th>خدمة</th>
              </tr>
            </thead>
            <tbody>
              {(data?.recent ?? []).map((t: any) => (
                <tr key={t.code}>
                  <td className="mono">{t.code}</td>
                  <td className="small">{t.service}</td>
                  <td>
                    <span className="chip small">{t.status}</span>
                  </td>
                  <td className="mono small">{t.wait_seconds != null ? fmtDuration(t.wait_seconds) : '—'}</td>
                  <td className="mono small">{t.service_seconds != null ? fmtDuration(t.service_seconds) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Shell>
  )
}
