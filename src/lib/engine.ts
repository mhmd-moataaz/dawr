import { randomBytes } from 'node:crypto'
import type { PoolClient } from 'pg'
import { one, q, withTx } from './db'
import { HttpError } from './http'

export { PRIORITY, AGING_STEP, AGING_CAP, scoreTicket, rankTickets } from './scoring'
export type { ScoreInput, Scored } from './scoring'

import { rankTickets as rank, type ScoreInput } from './scoring'

function randomToken() {
  return randomBytes(6).toString('hex')
}

async function event(
  c: PoolClient,
  ticketId: number | null,
  branchId: number,
  type: string,
  actor: string | null,
  payload: Record<string, unknown> = {}
) {
  await c.query(
    'insert into ticket_events (ticket_id, branch_id, type, actor, payload) values ($1,$2,$3,$4,$5)',
    [ticketId, branchId, type, actor, JSON.stringify(payload)]
  )
}

export type Ticket = {
  id: number
  branch_id: number
  service_id: number
  business_date: string
  number: number
  code: string
  token: string
  status: string
  priority: number
  priority_reason: string | null
  source: string
  guest_name: string | null
  phone: string | null
  user_id: number | null
  counter_id: number | null
  called_by: number | null
  parent_ticket_id: number | null
  recall_count: number
  created_at: string
  called_at: string | null
  started_at: string | null
  ended_at: string | null
  wait_seconds: number | null
  service_seconds: number | null
  note: string | null
}

export type CreateTicketInput = {
  serviceId: number
  source?: 'KIOSK' | 'MOBILE' | 'WEB' | 'QR' | 'TRANSFER'
  name?: string | null
  phone?: string | null
  priority?: number
  priorityReason?: string | null
  userId?: number | null
  parentTicketId?: number | null
  note?: string | null
  actor?: string | null
}

/**
 * Issue a ticket in ONE round trip.
 *
 * The CTE chain reads the service, resolves the Cairo business day, takes the
 * next number from the atomic dispenser, inserts the ticket and writes the
 * audit event, all in a single statement, so it is atomic without an explicit
 * BEGIN/COMMIT. One round trip matters: against a managed Postgres every extra
 * statement costs a network hop under load.
 */
export async function createTicket(input: CreateTicketInput): Promise<Ticket> {
  const priority = Math.max(0, Math.min(60, input.priority ?? 0))
  const rows = await q<Ticket>(
    `with svc as (
       select s.id, s.branch_id, s.code as service_code, s.name, b.timezone
         from services s join branches b on b.id = s.branch_id
        where s.id = $1 and s.is_active
     ),
     day as (select (now() at time zone (select timezone from svc))::date as d),
     num as (select dawr_next_number((select id from svc), (select d from day)) as n),
     ins as (
       insert into tickets
         (branch_id, service_id, business_date, number, code, token, priority, priority_reason,
          source, guest_name, phone, user_id, parent_ticket_id, note)
       select svc.branch_id, svc.id, day.d, num.n,
              svc.service_code || '-' || lpad(num.n::text, 3, '0'), $2, $3, $4, $5, $6, $7, $8, $9, $10
         from svc, day, num
       returning *
     ),
     ev as (
       insert into ticket_events (ticket_id, branch_id, type, actor, payload)
       select ins.id, ins.branch_id, 'created', $11,
              jsonb_build_object('source', ins.source, 'priority', ins.priority)
         from ins
     )
     select * from ins`,
    [
      input.serviceId,
      randomToken(),
      priority,
      input.priorityReason ?? null,
      input.source ?? 'MOBILE',
      input.name ?? null,
      input.phone ?? null,
      input.userId ?? null,
      input.parentTicketId ?? null,
      input.note ?? null,
      input.actor ?? input.name ?? null
    ]
  )
  if (!rows.length) throw new HttpError(404, 'service not found')
  return rows[0]
}

export async function ticketByToken(token: string) {
  return one<Ticket>('select * from tickets where token = $1', [token])
}

export async function ticketById(id: number) {
  return one<Ticket>('select * from tickets where id = $1', [id])
}

/** Call the next ticket for a counter. Returns null when the queue is empty. */
export async function callNext(counterId: number, userId: number, actorName: string) {
  return withTx(async (c) => {
    const counter = (await c.query('select * from counters where id = $1 for update', [counterId])).rows[0]
    if (!counter) throw new HttpError(404, 'counter not found')
    if (counter.status === 'OFFLINE') throw new HttpError(409, 'counter offline')

    const stale = await c.query(
      "update tickets set status = 'NO_SHOW', ended_at = now(), note = 'skipped by next call' where counter_id = $1 and status = 'CALLED' returning id",
      [counterId]
    )
    for (const row of stale.rows) {
      await event(c, row.id, counter.branch_id, 'no_show', actorName, { reason: 'skipped_by_next_call' })
    }

    const services = (
      await c.query('select service_id from counter_services where counter_id = $1', [counterId])
    ).rows.map((r) => r.service_id)
    if (!services.length) throw new HttpError(409, 'counter has no services')

    const waiting = (
      await c.query(
        "select t.id, t.number, t.code, t.priority, t.created_at, t.service_id, s.aging_seconds from tickets t join services s on s.id = t.service_id where t.service_id = any($1::int[]) and t.status = 'WAITING' order by t.created_at asc limit 500",
        [services]
      )
    ).rows as (ScoreInput & { id: number; code: string; service_id: number })[]

    for (const candidate of rank(waiting)) {
      const claimed = await c.query(
        "update tickets set status = 'CALLED', counter_id = $2, called_by = $3, called_at = now(), wait_seconds = greatest(0, floor(extract(epoch from (now() - created_at)))::int) where id = $1 and status = 'WAITING' returning *",
        [candidate.id, counterId, userId]
      )
      if (claimed.rowCount) {
        const ticket = claimed.rows[0] as Ticket
        await c.query(
          "update counters set current_ticket_id = $2, last_heartbeat_at = now(), status = 'ONLINE' where id = $1",
          [counterId, ticket.id]
        )
        await event(c, ticket.id, ticket.branch_id, 'called', actorName, {
          counter: counter.name,
          wait_seconds: ticket.wait_seconds,
          score: candidate.score,
          aging: candidate.aging
        })
        return ticket
      }
    }
    return null
  })
}

export async function startService(ticketId: number, counterId: number, actorName: string) {
  return withTx(async (c) => {
    const t = await c.query(
      "update tickets set status = 'SERVING', started_at = now() where id = $1 and counter_id = $2 and status = 'CALLED' returning *",
      [ticketId, counterId]
    )
    if (!t.rowCount) throw new HttpError(409, 'ticket is not called at this counter')
    await event(c, ticketId, t.rows[0].branch_id, 'serving', actorName, { counter_id: counterId })
    return t.rows[0] as Ticket
  })
}

export async function completeTicket(ticketId: number, counterId: number, actorName: string) {
  return withTx(async (c) => {
    const t = await c.query(
      "update tickets set status = 'DONE', ended_at = now(), service_seconds = greatest(0, floor(extract(epoch from (now() - coalesce(started_at, called_at))))::int) where id = $1 and counter_id = $2 and status in ('SERVING','CALLED') returning *",
      [ticketId, counterId]
    )
    if (!t.rowCount) throw new HttpError(409, 'no active ticket at this counter')
    const ticket = t.rows[0] as Ticket
    await c.query('update counters set current_ticket_id = null where id = $1', [counterId])
    await c.query(
      'update services set avg_service_seconds = greatest(30, round(0.7 * avg_service_seconds + 0.3 * $2)) where id = $1',
      [ticket.service_id, Math.max(30, ticket.service_seconds ?? 30)]
    )
    await event(c, ticketId, ticket.branch_id, 'done', actorName, { service_seconds: ticket.service_seconds })
    return ticket
  })
}

export async function markNoShow(ticketId: number, counterId: number, actorName: string) {
  return withTx(async (c) => {
    const t = await c.query(
      "update tickets set status = 'NO_SHOW', ended_at = now(), note = 'no show' where id = $1 and counter_id = $2 and status in ('CALLED','SERVING') returning *",
      [ticketId, counterId]
    )
    if (!t.rowCount) throw new HttpError(409, 'ticket is not called')
    await c.query('update counters set current_ticket_id = null where id = $1', [counterId])
    await event(c, ticketId, t.rows[0].branch_id, 'no_show', actorName, { counter_id: counterId })
    return t.rows[0] as Ticket
  })
}

export async function recallTicket(ticketId: number, counterId: number, actorName: string, toQueue = false) {
  return withTx(async (c) => {
    const t = await c.query(
      "update tickets set status = case when $3 then 'WAITING' else 'CALLED' end, counter_id = case when $3 then null else $2 end, called_at = case when $3 then null else now() end, recall_count = recall_count + 1, priority = least(priority + 10, 60), ended_at = null where id = $1 and status = 'NO_SHOW' returning *",
      [ticketId, counterId, toQueue]
    )
    if (!t.rowCount) throw new HttpError(409, 'ticket is not a no-show')
    if (!toQueue) {
      await c.query('update counters set current_ticket_id = $2 where id = $1', [counterId, ticketId])
    }
    await event(c, ticketId, t.rows[0].branch_id, 'recall', actorName, { to_queue: toQueue })
    return t.rows[0] as Ticket
  })
}

/** Move a ticket to another service; the original closes and a linked ticket is issued. */
export async function transferTicket(ticketId: number, toServiceId: number, actorName: string) {
  const original = await ticketById(ticketId)
  if (!original) throw new HttpError(404, 'ticket not found')
  if (!['CALLED', 'SERVING', 'WAITING', 'NO_SHOW'].includes(original.status)) {
    throw new HttpError(409, 'ticket already finished')
  }
  await withTx(async (c) => {
    await c.query("update tickets set status = 'TRANSFERRED', ended_at = now() where id = $1", [ticketId])
    await c.query('update counters set current_ticket_id = null where current_ticket_id = $1', [ticketId])
    await event(c, ticketId, original.branch_id, 'transferred_out', actorName, { to_service: toServiceId })
  })
  return createTicket({
    serviceId: toServiceId,
    source: 'TRANSFER',
    name: original.guest_name,
    phone: original.phone,
    priority: Math.min(60, original.priority + 10),
    priorityReason: 'transferred',
    userId: original.user_id,
    parentTicketId: original.id,
    note: 'transfer from ' + original.code,
    actor: actorName
  })
}

export async function heartbeat(counterId: number, userId: number) {
  const row = await one(
    "update counters set last_heartbeat_at = now(), status = case when status = 'OFFLINE' then 'ONLINE' else status end where id = $1 and (current_user_id = $2 or current_user_id is null) returning id, name, status, last_heartbeat_at",
    [counterId, userId]
  )
  if (!row) throw new HttpError(404, 'counter not found')
  return row
}

export async function setCounterStatus(
  counterId: number,
  status: 'ONLINE' | 'PAUSED' | 'OFFLINE',
  userId: number
) {
  return withTx(async (c) => {
    const row = await c.query(
      'update counters set status = $2, last_heartbeat_at = now(), current_user_id = coalesce(current_user_id, $3) where id = $1 returning *',
      [counterId, status, userId]
    )
    if (!row.rowCount) throw new HttpError(404, 'counter not found')
    if (status !== 'ONLINE') {
      const t = await c.query(
        "update tickets set status = 'WAITING', counter_id = null, called_at = null, started_at = null, priority = least(priority + 10, 60), note = 'requeued after counter stop' where counter_id = $1 and status in ('CALLED','SERVING') returning id",
        [counterId]
      )
      for (const row2 of t.rows) {
        await event(c, row2.id, row.rows[0].branch_id, 'requeued', 'system', { reason: status })
      }
      await c.query('update counters set current_ticket_id = null where id = $1', [counterId])
    }
    return row.rows[0]
  })
}

/** Watchdog: stale counters go offline and their live ticket returns to the queue exactly once. */
export async function sweep(staleSeconds = 25) {
  return withTx(async (c) => {
    const stale = await c.query(
      "update counters set status = 'OFFLINE', current_ticket_id = null where status in ('ONLINE','PAUSED') and (last_heartbeat_at is null or last_heartbeat_at < now() - make_interval(secs => $1)) returning id, name, branch_id",
      [staleSeconds]
    )
    const requeued: { id: number; code: string; counter: string }[] = []
    for (const counter of stale.rows) {
      const t = await c.query(
        "update tickets set status = 'WAITING', counter_id = null, called_at = null, started_at = null, priority = least(priority + 10, 60), note = 'requeued after counter outage' where counter_id = $1 and status in ('CALLED','SERVING') returning id, code",
        [counter.id]
      )
      for (const row of t.rows) {
        requeued.push({ id: row.id, code: row.code, counter: counter.name })
        await event(c, row.id, counter.branch_id, 'requeued', 'system', {
          reason: 'counter_offline',
          counter: counter.name
        })
      }
      await event(c, null, counter.branch_id, 'counter_offline', 'system', { counter: counter.name })
    }
    const noShows = await c.query(
      "update tickets t set status = 'NO_SHOW', ended_at = now(), note = 'call timeout' from services s where s.id = t.service_id and t.status = 'CALLED' and t.called_at < now() - make_interval(secs => s.no_show_grace_seconds) returning t.id, t.code, t.branch_id"
    )
    for (const row of noShows.rows) {
      await event(c, row.id, row.branch_id, 'no_show', 'system', { reason: 'call_timeout' })
    }
    return { offline: stale.rows, requeued, noShows: noShows.rows }
  })
}

/** Next tickets this counter would call, in engine order. */
export async function peekQueue(counterId: number, limit = 5) {
  const services = (
    await q<{ service_id: number }>('select service_id from counter_services where counter_id = $1', [counterId])
  ).map((r) => r.service_id)
  if (!services.length) return []
  const waiting = await q<ScoreInput & { id: number; code: string; service_id: number; service_name: string }>(
    'select t.id, t.number, t.code, t.priority, t.created_at, t.service_id, s.aging_seconds, s.name as service_name from tickets t join services s on s.id = t.service_id where t.service_id = any($1::int[]) and t.status = \'WAITING\' order by t.created_at asc limit 500',
    [services]
  )
  return rank(waiting).slice(0, limit)
}
