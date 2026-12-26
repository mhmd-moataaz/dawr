'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import Link from 'next/link'

const quick = [
  { role: 'موظف شباك', email: 'employee@dawr.app', to: '/console' },
  { role: 'مدير فرع', email: 'manager@dawr.app', to: '/admin' },
  { role: 'أدمن', email: 'admin@dawr.app', to: '/admin' },
  { role: 'طالب', email: 'student@dawr.app', to: '/book' }
]

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('employee@dawr.app')
  const [password, setPassword] = useState('Dawr12345')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent, target?: string) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password })
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'فشل تسجيل الدخول')
      const dest =
        target ??
        (data.role === 'EMPLOYEE' ? '/console' : data.role === 'STUDENT' ? '/book' : '/admin')
      router.push(dest)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطأ')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login-shell">
      <div className="card card-pad fade-up" style={{ width: '100%', maxWidth: 430 }}>
        <div className="row" style={{ marginBottom: 18 }}>
          <span className="brand-mark">د</span>
          <div>
            <h2 style={{ fontSize: 22 }}>دخول الموظفين</h2>
            <p className="small">كونسول الشباك ولوحة الفرع</p>
          </div>
        </div>
        <form onSubmit={submit} className="col">
          <div className="col" style={{ gap: 6 }}>
            <label>الإيميل</label>
            <input value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" autoComplete="username" />
          </div>
          <div className="col" style={{ gap: 6 }}>
            <label>كلمة السر</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              dir="ltr"
              autoComplete="current-password"
            />
          </div>
          {error && <div className="chip chip-bad">{error}</div>}
          <button className="btn btn-primary" disabled={busy} type="submit">
            {busy ? 'بيدخل…' : 'دخول'}
          </button>
        </form>

        <div className="small dim" style={{ margin: '18px 0 10px' }}>
          أو ادخل بحساب ديمو مباشرة
        </div>
        <div className="col" style={{ gap: 8 }}>
          {quick.map((q) => (
            <button
              key={q.email}
              className="list-row"
              style={{ cursor: 'pointer', width: '100%', font: 'inherit', color: 'inherit' }}
              onClick={(e) => {
                setEmail(q.email)
                setPassword('Dawr12345')
                void submit(e as React.FormEvent, q.to)
              }}
              type="button"
            >
              <span className="small">{q.role}</span>
              <span className="mono small dim" dir="ltr">
                {q.email}
              </span>
            </button>
          ))}
        </div>
        <div className="center small" style={{ marginTop: 16 }}>
          <Link href="/" className="dim">
            رجوع للرئيسية
          </Link>
        </div>
      </div>
    </div>
  )
}
