import type { Metadata, Viewport } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'دور · Dawr — منصة تشغيل الطوابير',
  description:
    'منصة حية لإدارة الطوابير والخدمات: تذاكر من الكشك أو الموبايل، محرك جدولة بالعدالة، شاشة عرض لحظية، ولوحة تحليلات.'
}

export const viewport: Viewport = {
  themeColor: '#06080f',
  width: 'device-width',
  initialScale: 1
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body>{children}</body>
    </html>
  )
}
