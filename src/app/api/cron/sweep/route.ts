import { sweep } from '@/lib/engine'
import { fail, ok } from '@/lib/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  try {
    const secret = process.env.CRON_SECRET
    if (secret) {
      const header = req.headers.get('authorization') ?? ''
      const token = header.replace(/^Bearer\s+/i, '')
      if (token !== secret) return ok({ error: 'unauthorized' }, { status: 401 })
    }
    const result = await sweep(25)
    return ok(result)
  } catch (err) {
    return fail(err)
  }
}

export async function GET(req: Request) {
  return POST(req)
}
