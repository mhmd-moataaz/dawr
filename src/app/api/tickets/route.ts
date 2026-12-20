import { currentUser } from '@/lib/auth'
import { createTicket } from '@/lib/engine'
import { fail, HttpError, ok } from '@/lib/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}))
    const serviceId = Number(body.serviceId)
    if (!serviceId) throw new HttpError(400, 'serviceId required')
    const source = ['KIOSK', 'MOBILE', 'WEB', 'QR'].includes(body.source) ? body.source : 'MOBILE'
    const user = await currentUser()
    const ticket = await createTicket({
      serviceId,
      source,
      name: body.name ? String(body.name).slice(0, 80) : null,
      phone: body.phone ? String(body.phone).slice(0, 30) : null,
      priority: Number(body.priority ?? 0),
      priorityReason: body.priorityReason ? String(body.priorityReason).slice(0, 120) : null,
      userId: user?.id ?? null,
      actor: user?.name ?? body.name ?? null
    })
    return ok({ ticket }, { status: 201 })
  } catch (err) {
    return fail(err)
  }
}
