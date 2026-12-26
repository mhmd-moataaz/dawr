import { fail, ok } from '@/lib/http'
import { ticketView } from '@/lib/snapshot'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await ctx.params
    const view = await ticketView(token)
    if (!view) return ok({ error: 'not found' }, { status: 404 })
    return ok(view)
  } catch (err) {
    return fail(err)
  }
}
