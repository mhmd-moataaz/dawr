import { createSession, verifyPassword } from '@/lib/auth'
import { one } from '@/lib/db'
import { fail, HttpError, ok } from '@/lib/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}))
    const email = String(body.email ?? '').trim().toLowerCase()
    const password = String(body.password ?? '')
    if (!email || !password) throw new HttpError(400, 'email and password required')
    const user = await one<{ id: number; password_hash: string; role: string; name: string }>(
      'select id, password_hash, role, name from users where lower(email) = $1 and is_active',
      [email]
    )
    if (!user || !verifyPassword(password, user.password_hash)) {
      throw new HttpError(401, 'invalid credentials')
    }
    await createSession(user.id)
    return ok({ id: user.id, name: user.name, role: user.role })
  } catch (err) {
    return fail(err)
  }
}
