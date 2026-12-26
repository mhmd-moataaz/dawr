import { requireUser } from '@/lib/auth'
import { q } from '@/lib/db'
import { fail, ok } from '@/lib/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const user = await requireUser(['EMPLOYEE', 'BRANCH_MANAGER', 'ADMIN'])
    const counters = await q(
      'select c.id, c.name, c.code, c.status, c.last_heartbeat_at, c.current_user_id, coalesce(array_agg(cs.service_id) filter (where cs.service_id is not null), array[]::int[]) as service_ids from counters c left join counter_services cs on cs.counter_id = c.id where c.branch_id = coalesce($1, c.branch_id) group by c.id order by c.code',
      [user.branch_id]
    )
    const services = await q(
      'select id, name, code from services where branch_id = coalesce($1, branch_id) and is_active order by code',
      [user.branch_id]
    )
    return ok({ user, counters, services })
  } catch (err) {
    return fail(err)
  }
}
