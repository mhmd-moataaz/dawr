import { fail, num, ok } from '@/lib/http'
import { snapshot } from '@/lib/snapshot'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    const url = new URL(req.url)
    const branchId = num(url.searchParams.get('branch'), 1)
    return ok(await snapshot(branchId))
  } catch (err) {
    return fail(err)
  }
}
