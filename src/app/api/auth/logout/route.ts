import { destroySession } from '@/lib/auth'
import { fail, ok } from '@/lib/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST() {
  try {
    await destroySession()
    return ok({ ok: true })
  } catch (err) {
    return fail(err)
  }
}
