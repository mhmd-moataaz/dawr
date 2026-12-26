'use client'

import Link from 'next/link'
import { Shell } from '@/components/Shell'
import { fmtDuration, useLive } from '@/lib/useLive'

const features = [
  {
    t: 'تذاكر من كل مكان',
    d: 'كشك على الباب، حجز من الموبايل، وQR على التذكرة يفتح صفحة المتابعة.'
  },
  {
    t: 'محرك جدولة بالعدالة',
    d: 'أولوية للحالات الخاصة، وaging كل فترة ترفع اللي مستني من غير ما حد يتخطى حد.'
  },
  {
    t: 'شاشة لحظية بـ WebSocket',
    d: 'النداء بيوصل للشاشة والموبايل في نفس اللحظة، مع نداء صوتي عربي.'
  },
  {
    t: 'heartbeat للشبابيك',
    d: 'لو شباك وقع وسط الخدمة، التذكرة ترجع للطابور مرة واحدة بالظبط من غير تكرار.'
  },
  {
    t: 'تحليلات وتوقّع الانتظار',
    d: 'متوسط وp95 للانتظار، إنتاجية الساعة، ونسبة الغياب، وتوقع وقت لكل خدمة.'
  },
  {
    t: 'اختبار حمل بـ C++',
    d: 'مولّد حمل ومحاكي جدولة بيقيسوا p95 ومتوسط الانتظار من غير أي مكتبة خارجية.'
  }
]

const accounts = [
  { role: 'طالب', email: 'student@dawr.app' },
  { role: 'موظف شباك', email: 'employee@dawr.app' },
  { role: 'مدير فرع', email: 'manager@dawr.app' },
  { role: 'أدمن', email: 'admin@dawr.app' }
]

export default function Home() {
  const { snapshot, mode } = useLive(1)

  return (
    <Shell>
      <section style={{ position: 'relative', padding: '40px 0 26px' }}>
        <div className="hero-glow" style={{ top: -120, insetInlineEnd: -60 }} />
        <span className="chip chip-brand fade-up">منصة تشغيل طوابير · Real-time</span>
        <h1 className="fade-up" style={{ marginTop: 18, maxWidth: 760 }}>
          طابور من غير <span className="grad">زحمة</span>، وقرار من غير تخمين.
        </h1>
        <p className="fade-up" style={{ marginTop: 16, maxWidth: 620, fontSize: 17 }}>
          دور بيشغّل الطوابير في أي مكان بيقدّم خدمة: شؤون طلاب، عيادة، معمل، مكتبة. الطالب بياخد
          رقمه من موبايله أو من الكشك، بيشوف دوره على الشاشة، والموظف بينادي الدور من الكونسول — كله
          في نفس اللحظة.
        </p>
        <div className="row" style={{ marginTop: 26, flexWrap: 'wrap' }}>
          <Link className="btn btn-primary btn-lg" href="/kiosk">
            خد رقم من الكشك
          </Link>
          <Link className="btn btn-lg" href="/book">
            احجز من موبايلك
          </Link>
          <Link className="btn btn-ghost btn-lg" href="/display">
            شوف الشاشة الحية
          </Link>
        </div>
      </section>

      <section className="grid g4" style={{ marginTop: 8 }}>
        <div className="card kpi">
          <span className="l">في الانتظار دلوقتي</span>
          <span className="v">{snapshot?.stats.open ?? '—'}</span>
        </div>
        <div className="card kpi">
          <span className="l">اتخدم النهاردة</span>
          <span className="v">{snapshot?.stats.done ?? '—'}</span>
        </div>
        <div className="card kpi">
          <span className="l">متوسط الانتظار</span>
          <span className="v">{snapshot ? fmtDuration(snapshot.stats.avg_wait_seconds) : '—'}</span>
        </div>
        <div className="card kpi">
          <span className="l">p95 للانتظار</span>
          <span className="v">{snapshot ? fmtDuration(snapshot.stats.p95_wait_seconds) : '—'}</span>
        </div>
      </section>

      <section className="card card-pad" style={{ marginTop: 16 }}>
        <div className="row-between" style={{ marginBottom: 14 }}>
          <h3>الشبابيك الآن</h3>
          <span className={mode === 'ws' ? 'chip chip-ok' : 'chip'}>
            <span className={mode === 'ws' ? 'dot dot-ok' : 'dot dot-warn'} />
            {mode === 'ws' ? 'WebSocket متصل' : 'تحديث كل ثانيتين'}
          </span>
        </div>
        <div className="grid g3">
          {(snapshot?.counters ?? []).map((c) => (
            <div key={c.id} className={c.current ? 'card card-pad called' : 'card card-pad'}>
              <div className="row-between">
                <strong>{c.name}</strong>
                <span className={c.status === 'ONLINE' ? 'chip chip-ok' : 'chip'}>
                  {c.status === 'ONLINE' ? 'شغال' : c.status === 'PAUSED' ? 'موقوف' : 'مفصول'}
                </span>
              </div>
              <div className="row" style={{ marginTop: 10, justifyContent: 'space-between' }}>
                <span className="muted small">بيخدم</span>
                <span className="ticket-code" style={{ fontSize: 26, color: c.current ? 'var(--brand)' : 'var(--dim)' }}>
                  {c.current?.code ?? '—'}
                </span>
              </div>
              <div className="row small muted" style={{ marginTop: 6 }}>
                التالي: {c.next.map((n) => n.code).join(' · ') || 'مفيش'}
              </div>
            </div>
          ))}
          {!snapshot && <div className="muted">جاري التحميل…</div>}
        </div>
      </section>

      <section className="grid g3" style={{ marginTop: 16 }}>
        {features.map((f) => (
          <div key={f.t} className="card card-pad card-hover">
            <h3>{f.t}</h3>
            <p style={{ marginTop: 8, fontSize: 14 }}>{f.d}</p>
          </div>
        ))}
      </section>

      <section className="card card-pad" style={{ marginTop: 16 }}>
        <div className="row-between" style={{ flexWrap: 'wrap' }}>
          <div>
            <h3>حسابات الديمو</h3>
            <p className="small" style={{ marginTop: 6 }}>
              كلمة السر للكل: <span className="mono">Dawr12345</span>
            </p>
          </div>
          <Link href="/login" className="btn btn-primary">
            دخول سريع
          </Link>
        </div>
        <div className="grid g4" style={{ marginTop: 16 }}>
          {accounts.map((a) => (
            <div key={a.email} className="list-row">
              <span className="small">{a.role}</span>
              <span className="mono small dim">{a.email}</span>
            </div>
          ))}
        </div>
      </section>

      <footer className="small dim" style={{ padding: '26px 0 40px', textAlign: 'center' }}>
        دور · مشروع تاسك 03 — Next.js + PostgreSQL + WebSocket + C++
      </footer>
    </Shell>
  )
}
