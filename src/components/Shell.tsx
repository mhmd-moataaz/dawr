import Link from 'next/link'
import type { ReactNode } from 'react'

const links = [
  { href: '/kiosk', label: 'الكشك' },
  { href: '/book', label: 'احجز من موبايلك' },
  { href: '/display', label: 'الشاشة' },
  { href: '/console', label: 'الكونسول' },
  { href: '/admin', label: 'الإدارة' }
]

export function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="wrap">
      <div className="topbar">
        <Link href="/" className="brand">
          <span className="brand-mark">د</span>
          <span>
            دور <span className="dim small mono">DAWR</span>
          </span>
        </Link>
        <nav className="nav">
          {links.map((l) => (
            <Link key={l.href} href={l.href}>
              {l.label}
            </Link>
          ))}
          <Link href="/login" className="chip chip-brand">
            دخول الموظفين
          </Link>
        </nav>
      </div>
      {children}
    </div>
  )
}
