import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'
import { q, one } from './db'
import { HttpError } from './http'

export const SESSION_COOKIE = 'dawr_session'
const SESSION_DAYS = 7

export type Role = 'STUDENT' | 'EMPLOYEE' | 'BRANCH_MANAGER' | 'ADMIN'

export type SessionUser = {
  id: number
  name: string
  email: string
  role: Role
  branch_id: number | null
}

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex')
  const key = scryptSync(password, salt, 64).toString('hex')
  return 'scrypt$' + salt + '$' + key
}

export function verifyPassword(password: string, stored: string) {
  const [scheme, salt, key] = stored.split('$')
  if (scheme !== 'scrypt' || !salt || !key) return false
  const derived = scryptSync(password, salt, 64)
  const expected = Buffer.from(key, 'hex')
  return derived.length === expected.length && timingSafeEqual(derived, expected)
}

function sha256(value: string) {
  return createHash('sha256').update(value).digest('hex')
}

export async function createSession(userId: number) {
  const token = randomBytes(32).toString('base64url')
  const expires = new Date(Date.now() + SESSION_DAYS * 86400000)
  await q('insert into sessions (token_hash, user_id, expires_at) values ($1,$2,$3)', [
    sha256(token),
    userId,
    expires
  ])
  const jar = await cookies()
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires
  })
  return token
}

export async function destroySession() {
  const jar = await cookies()
  const token = jar.get(SESSION_COOKIE)?.value
  if (token) await q('delete from sessions where token_hash = $1', [sha256(token)])
  jar.delete(SESSION_COOKIE)
}

export async function currentUser(): Promise<SessionUser | null> {
  const jar = await cookies()
  const token = jar.get(SESSION_COOKIE)?.value
  if (!token) return null
  return one<SessionUser>(
    'select u.id, u.name, u.email, u.role, u.branch_id from sessions s join users u on u.id = s.user_id where s.token_hash = $1 and s.expires_at > now() and u.is_active',
    [sha256(token)]
  )
}

export async function requireUser(roles?: Role[]): Promise<SessionUser> {
  const user = await currentUser()
  if (!user) throw new HttpError(401, 'login required')
  if (roles && !roles.includes(user.role)) throw new HttpError(403, 'not allowed')
  return user
}
