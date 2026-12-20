import { requireUser } from '@/lib/auth'
import { heartbeat } from '@/lib/engine'
import { fail, HttpError, ok } from '@/lib/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  try {
    const user = await requireUser(['EMPLOYEE', 'BRANCH_MANAGER', 'ADMIN'])
    const body = await req.json().catch(() => ({}))
    const counterId = Number(body.counterId)
    if (!counterId) throw new HttpError(400, 'counterId required')
    const counter = await heartbeat(counterId, user.id)
    return ok({ counter })
  } catch (err) {
    return fail(err)
  }
}
