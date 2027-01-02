'use client'

import { useEffect, useRef, useState } from 'react'
import { useLive } from '@/lib/useLive'
import { TicketNumber } from '@/components/TicketNumber'

function speak(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
  const utter = new SpeechSynthesisUtterance(text)
  const voices = window.speechSynthesis.getVoices()
  const arabic = voices.find((v) => v.lang?.toLowerCase().startsWith('ar'))
  if (arabic) utter.voice = arabic
  utter.lang = 'ar-EG'
  utter.rate = 0.92
  utter.pitch = 1
  window.speechSynthesis.cancel()
  window.speechSynthesis.speak(utter)
}

function ding() {
  try {
    const Ctx = window.AudioContext ?? (window as any).webkitAudioContext
    const ctx = new Ctx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(880, ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.18)
    gain.gain.setValueAtTime(0.0001, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.03)
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.5)
    osc.connect(gain).connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.5)
  } catch {}
}

export default function DisplayPage() {
  const { snapshot, mode } = useLive(1)
  const [now, setNow] = useState(() => new Date())
  const [sound, setSound] = useState(false)
  const [flashId, setFlashId] = useState<string | null>(null)
  const lastKey = useRef<string>('')

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
    window.speechSynthesis.getVoices()
    const handler = () => window.speechSynthesis.getVoices()
    window.speechSynthesis.addEventListener?.('voiceschanged', handler)
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', handler)
  }, [])

  useEffect(() => {
    const call = snapshot?.recent_calls?.[0]
    if (!call) return
    const key = call.code + '|' + call.counter + '|' + call.at
    if (key === lastKey.current) return
    lastKey.current = key
    setFlashId(call.code)
    const timer = setTimeout(() => setFlashId(null), 4000)
    if (sound) {
      ding()
      setTimeout(() => speak('رقم ' + call.code.split('-').join(' ') + '، ' + call.counter), 700)
    }
    return () => clearTimeout(timer)
  }, [snapshot, sound])

  const queues = snapshot?.services ?? []

  return (
    <div className="screen" style={{ padding: '22px 30px 0' }}>
      <div className="row-between" style={{ paddingBottom: 16 }}>
        <div className="row" style={{ gap: 16 }}>
          <span className="brand-mark" style={{ width: 46, height: 46, fontSize: 22 }}>
            د
          </span>
          <div>
            <div style={{ fontSize: 24, fontWeight: 900 }}>{snapshot?.branch?.name ?? 'الفرع'}</div>
            <div className="small dim mono">DAWR · LIVE DISPLAY</div>
          </div>
        </div>
        <div className="row" style={{ gap: 18 }}>
          <button className={sound ? 'btn btn-sm btn-primary' : 'btn btn-sm'} onClick={() => setSound((s) => !s)}>
            {sound ? 'الصوت شغال' : 'تشغيل النداء الصوتي'}
          </button>
          <span className={mode === 'ws' ? 'chip chip-ok' : 'chip'}>
            <span className={mode === 'ws' ? 'dot dot-ok' : 'dot dot-warn'} /> {mode === 'ws' ? 'WebSocket' : 'Polling'}
          </span>
          <div className="mono" style={{ fontSize: 30, fontWeight: 700 }} suppressHydrationWarning>
            {now.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}
          </div>
        </div>
      </div>

      <div className="display-grid">
        {(snapshot?.counters ?? []).map((c) => {
          const isFlashing = c.current && flashId === c.current.code
          return (
            <div key={c.id} className={'card card-pad' + (c.current ? ' called' : '') + (isFlashing ? ' flash' : '')}>
              <div className="row-between">
                <div className="row" style={{ gap: 10 }}>
                  <span className="chip chip-brand">{c.code}</span>
                  <strong style={{ fontSize: 20 }}>{c.name}</strong>
                </div>
                <span className={c.status === 'ONLINE' ? 'chip chip-ok' : c.status === 'PAUSED' ? 'chip chip-warn' : 'chip'}>
                  {c.status === 'ONLINE' ? 'شغال' : c.status === 'PAUSED' ? 'موقوف' : 'مفصول'}
                </span>
              </div>

              <div className="center" style={{ padding: '18px 0 6px' }}>
                <div
                  className="ticket-code"
                  style={
                    c.current
                      ? { fontSize: 'clamp(44px,6.2vw,88px)', color: 'var(--brand)', maxWidth: '100%' }
                      : { fontSize: 'clamp(22px,2.4vw,30px)', color: 'rgba(255,255,255,0.28)', letterSpacing: 1 }
                  }
                >
                  {c.current ? (
                    <TicketNumber code={c.current.code} />
                  ) : (
                    <span style={{ color: 'rgba(255,255,255,0.22)', fontSize: 'clamp(40px,5vw,64px)' }}>
                      {c.next[0]?.code ?? '—'}
                    </span>
                  )}
                </div>
                <div className="small muted" style={{ marginTop: 6 }}>
                  {c.current?.status === 'SERVING' ? 'جاري الخدمة' : c.current ? 'تم النداء' : 'التالي في الطابور'}
                </div>
              </div>

              <div className="row small dim" style={{ justifyContent: 'space-between', borderTop: '1px solid var(--line)', paddingTop: 12 }}>
                <span>التالي</span>
                <span className="mono">{c.next.map((n) => n.code).join('  ·  ') || '—'}</span>
              </div>
            </div>
          )
        })}
      </div>

      <div className="grid g4" style={{ marginTop: 18 }}>
        {queues.map((s) => (
          <div key={s.id} className="card card-pad">
            <div className="row-between">
              <strong className="small">{s.name}</strong>
              <span className="chip chip-brand">{s.waiting}</span>
            </div>
            <div className="row small dim" style={{ marginTop: 8, justifyContent: 'space-between' }}>
              <span>انتظار متوقع</span>
              <span className="mono">{s.eta_minutes} د</span>
            </div>
            <div className="bar" style={{ marginTop: 10 }}>
              <i style={{ width: Math.min(100, s.waiting * 8) + '%' }} />
            </div>
          </div>
        ))}
      </div>

      <div className="ticker" style={{ marginTop: 20 }}>
        <span>
          {(snapshot?.recent_calls ?? []).map((c) => `تم نداء ${c.code} على ${c.counter}`).join('   ·   ') ||
            'أهلاً بكم — خدوا رقمكم من الكشك أو من الموبايل'}
        </span>
      </div>
    </div>
  )
}
