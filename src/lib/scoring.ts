/**
 * Pure scheduling math: no database, no framework, so it can be unit tested.
 *
 * score = base priority + aging boost
 *   base priority: 0 normal, 20 special case, 40 urgent
 *   aging: +10 for every full aging window a ticket has waited, capped at +60
 * The cap keeps a special case from starving: a normal ticket that waited long
 * enough always overtakes a fresh special one, and the special one still
 * climbs, so nobody waits forever and nobody is jumped indefinitely.
 */
export const PRIORITY = { NORMAL: 0, SPECIAL: 20, URGENT: 40 } as const
export const AGING_STEP = 10
export const AGING_CAP = 60

export type ScoreInput = {
  priority: number
  created_at: Date | string
  aging_seconds: number
  number: number
}

export type Scored<T> = T & { wait_seconds: number; aging: number; score: number }

export function scoreTicket(t: ScoreInput, now = Date.now()) {
  const created = typeof t.created_at === 'string' ? new Date(t.created_at) : t.created_at
  const waitSeconds = Math.max(0, Math.floor((now - created.getTime()) / 1000))
  const tiers = Math.floor(waitSeconds / Math.max(30, t.aging_seconds))
  const aging = Math.min(tiers * AGING_STEP, AGING_CAP)
  return { wait_seconds: waitSeconds, aging, score: t.priority + aging }
}

/** Highest score first, then oldest, then lowest ticket number. */
export function rankTickets<T extends ScoreInput>(list: T[], now = Date.now()): Scored<T>[] {
  return list
    .map((t) => ({ ...t, ...scoreTicket(t, now) }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score
      const at = new Date(a.created_at).getTime()
      const bt = new Date(b.created_at).getTime()
      if (at !== bt) return at - bt
      return a.number - b.number
    })
}
