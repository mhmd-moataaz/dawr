'use client'

import Link from 'next/link'
import { motion, useMotionTemplate, useMotionValue, useSpring } from 'motion/react'
import { Shell } from '@/components/Shell'
import { fmtDuration, useLive } from '@/lib/useLive'
import { fadeUp, stagger, spring } from '@/lib/motion'
import { TicketNumber } from '@/components/TicketNumber'
import { useEffect } from 'react'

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
  const mx = useMotionValue(-400)
  const my = useMotionValue(-400)
  const sx = useSpring(mx, { stiffness: 120, damping: 24, mass: 0.6 })
  const sy = useSpring(my, { stiffness: 120, damping: 24, mass: 0.6 })
  const spotlightBg = useMotionTemplate`radial-gradient(520px circle at ${sx}px ${sy}px, rgba(76, 201, 240, 0.13), rgba(123, 97, 255, 0.06) 40%, transparent 68%)`

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      mx.set(e.clientX)
      my.set(e.clientY)
    }
    window.addEventListener('pointermove', onMove)
    return () => window.removeEventListener('pointermove', onMove)
  }, [mx, my])

  return (
    <Shell>
      <motion.div className="spotlight" style={{ background: spotlightBg }} />
      <section style={{ position: 'relative', padding: '40px 0 26px' }}>
        <div className="hero-glow" style={{ top: -120, insetInlineEnd: -60 }} />
        <span className="chip chip-brand fade-up">منصة تشغيل طوابير · Real-time</span>
        <motion.h1
          initial={{ opacity: 0, y: 22 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...spring, delay: 0.05 }}
          style={{ marginTop: 18, maxWidth: 760 }}
        >
          طابور من غير <span className="shine">زحمة</span>، وقرار من غير تخمين.
        </motion.h1>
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
          <span className="v"><TicketNumber code={String(snapshot?.stats.open ?? 0)} /></span>
        </div>
        <div className="card kpi">
          <span className="l">اتخدم النهاردة</span>
          <span className="v"><TicketNumber code={String(snapshot?.stats.done ?? 0)} /></span>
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
          {(snapshot?.counters ?? []).map((c, i) => (
            <motion.div
              key={c.id}
              className={c.current ? 'card card-pad called' : 'card card-pad'}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...spring, delay: i * 0.05 }}
              whileHover={{ y: -4 }}
            >
              <div className="row-between">
                <strong>{c.name}</strong>
                <span className={c.status === 'ONLINE' ? 'chip chip-ok' : 'chip'}>
                  {c.status === 'ONLINE' ? 'شغال' : c.status === 'PAUSED' ? 'موقوف' : 'مفصول'}
                </span>
              </div>
              <div className="row" style={{ marginTop: 10, justifyContent: 'space-between' }}>
                <span className="muted small">بيخدم</span>
                <span className="ticket-code" style={{ fontSize: 26, color: c.current ? 'var(--brand)' : 'var(--dim)' }}>
                  <TicketNumber code={c.current?.code} />
                </span>
              </div>
              <div className="row small muted" style={{ marginTop: 6 }}>
                التالي: {c.next.map((n) => n.code).join(' · ') || 'مفيش'}
              </div>
            </motion.div>
          ))}
          {!snapshot && <div className="muted">جاري التحميل…</div>}
        </div>
      </section>

      <motion.section
        className="grid g3"
        style={{ marginTop: 16 }}
        variants={stagger}
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, margin: '-80px' }}
      >
        {features.map((f, i) => (
          <motion.div
            key={f.t}
            className="card card-pad tilt"
            variants={fadeUp}
            custom={i}
            whileHover={{ y: -6, rotateX: 3, rotateY: -3, scale: 1.01 }}
            transition={spring}
            style={{ transformPerspective: 900 }}
          >
            <h3>{f.t}</h3>
            <p style={{ marginTop: 8, fontSize: 14 }}>{f.d}</p>
          </motion.div>
        ))}
      </motion.section>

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
