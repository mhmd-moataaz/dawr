import { requireUser } from '@/lib/auth'
import {
  callNext,
  completeTicket,
  markNoShow,
  recallTicket,
  setCounterStatus,
  startService,
  transferTicket
} from '@/lib/engine'
import { one } from '@/lib/db'
import { fail, HttpError, ok } from '@/lib/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Body = {
  action: string
  counterId?: number
  ticketId?: number
  toServiceId?: number
  toQueue?: boolean
}

export async function POST(req: Request) {
  try {
    const user = await requireUser(['EMPLOYEE', 'BRANCH_MANAGER', 'ADMIN'])
    const body = (await req.json().catch(() => ({}))) as Body
    const counterId = Number(body.counterId)
    if (!counterId) throw new HttpError(400, 'counterId required')
    const counter = await one<{ id: number; branch_id: number; current_user_id: number | null }>(
      'select id, branch_id, current_user_id from counters where id = $1',
      [counterId]
    )
    if (!counter) throw new HttpError(404, 'counter not found')
    if (user.role !== 'ADMIN' && user.branch_id && counter.branch_id !== user.branch_id) {
      throw new HttpError(403, 'counter belongs to another branch')
    }

    switch (body.action) {
      case 'call_next': {
        const ticket = await callNext(counterId, user.id, user.name)
        return ok({ ticket })
      }
      case 'start': {
        const ticket = await startService(Number(body.ticketId), counterId, user.name)
        return ok({ ticket })
      }
      case 'complete': {
        const ticket = await completeTicket(Number(body.ticketId), counterId, user.name)
        return ok({ ticket })
      }
      case 'no_show': {
        const ticket = await markNoShow(Number(body.ticketId), counterId, user.name)
        return ok({ ticket })
      }
      case 'recall': {
        const ticket = await recallTicket(Number(body.ticketId), counterId, user.name, !!body.toQueue)
        return ok({ ticket })
      }
      case 'transfer': {
        const ticket = await transferTicket(Number(body.ticketId), Number(body.toServiceId), user.name)
        return ok({ ticket })
      }
      case 'pause': {
        return ok({ counter: await setCounterStatus(counterId, 'PAUSED', user.id) })
      }
      case 'resume': {
        return ok({ counter: await setCounterStatus(counterId, 'ONLINE', user.id) })
      }
      case 'offline': {
        return ok({ counter: await setCounterStatus(counterId, 'OFFLINE', user.id) })
      }
      default:
        throw new HttpError(400, 'unknown action')
    }
  } catch (err) {
    return fail(err)
  }
}
