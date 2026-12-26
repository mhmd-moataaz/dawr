import { one } from '@/lib/db'
import { fail, ok } from '@/lib/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const db = await one<{ now: string }>('select now()::text as now')
    return ok({ ok: true, db: db?.now, ts: Date.now() })
  } catch (err) {
    return fail(err)
  }
}
