import { currentUser } from '@/lib/auth'
import { fail, ok } from '@/lib/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    return ok({ user: await currentUser() })
  } catch (err) {
    return fail(err)
  }
}
