import { requireUser } from '@/lib/auth'
import { fail, num, ok } from '@/lib/http'
import { adminStats, snapshot } from '@/lib/snapshot'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    await requireUser(['BRANCH_MANAGER', 'ADMIN'])
    const url = new URL(req.url)
    const branchId = num(url.searchParams.get('branch'), 1)
    const [stats, snap] = await Promise.all([adminStats(branchId), snapshot(branchId)])
    return ok({ ...stats, snapshot: snap })
  } catch (err) {
    return fail(err)
  }
}
