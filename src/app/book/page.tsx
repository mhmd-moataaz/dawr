'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { Shell } from '@/components/Shell'
import { useLive } from '@/lib/useLive'

export default function BookPage() {
  const { snapshot } = useLive(1)
  const [serviceId, setServiceId] = useState<number | null>(null)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [priority, setPriority] = useState(0)
  const [reason, setReason] = useState('')
  const [ticket, setTicket] = useState<any>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const services = snapshot?.services ?? []
  const chosen = services.find((s) => s.id === serviceId) ?? services[0]

  const appUrl = useMemo(() => {
    if (process.env.NEXT_PUBLIC_APP_URL) return process.env.NEXT_PUBLIC_APP_URL
    return typeof window !== 'undefined' ? window.location.origin : ''
  }, [])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!chosen) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/tickets', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          serviceId: chosen.id,
          source: 'MOBILE',
          name: name || null,
          phone: phone || null,
          priority,
          priorityReason: priority > 0 ? reason || (priority === 40 ? 'حالة عاجلة' : 'حالة خاصة') : null
        })
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'failed')
      setTicket(data.ticket)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'error')
    } finally {
      setBusy(false)
    }
  }

  if (ticket) {
    const link = appUrl + '/t/' + ticket.token
    return (
      <Shell>
        <div className="card card-pad pop" style={{ maxWidth: 620, margin: '40px auto', textAlign: 'center' }}>
          <div className="chip chip-ok">تم الحجز · {chosen?.name}</div>
          <div className="ticket-code grad" style={{ fontSize: 96, margin: '14px 0 6px' }}>
            {ticket.code}
          </div>
          <p>احتفظ باللينك ده، بيتحدّث لوحده كل ما دورك يقرب.</p>
          <img
            src={'/api/qr?text=' + encodeURIComponent(link)}
            alt="QR"
            width={200}
            height={200}
            style={{ margin: '18px auto', borderRadius: 16, background: '#fff', padding: 8 }}
          />
          <div className="mono small" dir="ltr" style={{ wordBreak: 'break-all', marginBottom: 18 }}>
            {link}
          </div>
          <div className="row" style={{ justifyContent: 'center' }}>
            <Link className="btn btn-primary" href={'/t/' + ticket.token}>
              افتح صفحة المتابعة
            </Link>
            <button className="btn btn-ghost" onClick={() => setTicket(null)}>
              تذكرة تانية
            </button>
          </div>
        </div>
      </Shell>
    )
  }

  return (
    <Shell>
      <div className="grid g2" style={{ alignItems: 'start' }}>
        <div className="card card-pad">
          <h1 style={{ fontSize: 34 }}>احجز دورك من البيت</h1>
          <p style={{ marginTop: 8 }}>اختار الخدمة، سيب اسمك لو حبيت، وخد رقمك قبل ما توصل.</p>
          <form onSubmit={submit} className="col" style={{ marginTop: 20 }}>
            <div className="col" style={{ gap: 6 }}>
              <label>الخدمة</label>
              <select
                value={chosen?.id ?? ''}
                onChange={(e) => setServiceId(Number(e.target.value))}
                style={{ appearance: 'none' }}
              >
                {services.map((s) => (
                  <option key={s.id} value={s.id} style={{ background: '#0b1020' }}>
                    {s.name} — {s.waiting} في الانتظار
                  </option>
                ))}
              </select>
            </div>
            <div className="grid g2" style={{ gap: 12 }}>
              <div className="col" style={{ gap: 6 }}>
                <label>الاسم (اختياري)</label>
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="محمد" />
              </div>
              <div className="col" style={{ gap: 6 }}>
                <label>الموبايل (اختياري)</label>
                <input value={phone} onChange={(e) => setPhone(e.target.value)} dir="ltr" placeholder="01xxxxxxxxx" />
              </div>
            </div>
            <div className="col" style={{ gap: 6 }}>
              <label>نوع الحالة</label>
              <select value={priority} onChange={(e) => setPriority(Number(e.target.value))} style={{ appearance: 'none' }}>
                <option value={0} style={{ background: '#0b1020' }}>
                  عادي
                </option>
                <option value={20} style={{ background: '#0b1020' }}>
                  حالة خاصة (كبر سن / إعاقة / حمل)
                </option>
                <option value={40} style={{ background: '#0b1020' }}>
                  عاجل (موعد / طارئ)
                </option>
              </select>
            </div>
            {priority > 0 && (
              <div className="col" style={{ gap: 6 }}>
                <label>سبب الأولوية</label>
                <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="مثال: كرسي متحرك" />
              </div>
            )}
            {error && <div className="chip chip-bad">{error}</div>}
            <button className="btn btn-primary btn-lg" disabled={busy || !chosen} type="submit">
              {busy ? 'بيحجز…' : 'خد رقمي'}
            </button>
          </form>
        </div>

        <div className="col">
          <div className="card card-pad">
            <h3>الخدمات والانتظار المتوقع</h3>
            <div style={{ marginTop: 14 }}>
              {services.map((s) => (
                <div key={s.id} className="list-row">
                  <span>
                    <span className="mono dim" style={{ marginInlineEnd: 8 }}>
                      {s.code}
                    </span>
                    {s.name}
                  </span>
                  <span className="row small">
                    <span className="chip">{s.waiting} منتظر</span>
                    <span className="chip chip-brand">{s.eta_minutes} د</span>
                  </span>
                </div>
              ))}
              {!services.length && <p className="small">جاري التحميل…</p>}
            </div>
          </div>
          <div className="card card-pad">
            <h3>ليه الأولوية والعدالة؟</h3>
            <p className="small" style={{ marginTop: 8 }}>
              الحالات الخاصة بتاخد أولوية أعلى، لكن النظام بيزوّد أولوية أي حد مستني كل فترة (aging)، فمفيش حد
              بيفضل في آخر الطابور للأبد.
            </p>
          </div>
        </div>
      </div>
    </Shell>
  )
}
