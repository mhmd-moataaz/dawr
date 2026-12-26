import { q, one } from './db'
import { rankTickets, type ScoreInput } from './scoring'

export type Snapshot = {
  ts: number
  branch: { id: number; name: string; code: string }
  services: {
    id: number
    name: string
    code: string
    waiting: number
    online_counters: number
    avg_service_seconds: number
    eta_minutes: number
  }[]
  counters: {
    id: number
    name: string
    code: string
    status: string
    last_heartbeat_at: string | null
    current: { id: number; code: string; number: number; status: string; priority: number; started_at: string | null } | null
    next: { code: string; number: number; priority: number }[]
  }[]
  queues: Record<string, { code: string; number: number; priority: number; wait_seconds: number; service_id: number }[]>
  recent_calls: { code: string; number: number; counter: string; at: string }[]
  no_shows: { id: number; code: string; number: number; service_id: number }[]
  stats: {
    total: number
    open: number
    done: number
    no_show: number
    avg_wait_seconds: number
    p95_wait_seconds: number
    avg_service_seconds: number
  }
}

export async function snapshot(branchId: number): Promise<Snapshot> {
  const [branch, services, counters, waiting, calls, stats, noShows] = await Promise.all([
    one<{ id: number; name: string; code: string }>('select id, name, code from branches where id = $1', [branchId]),
    q<any>(
      `select s.id, s.name, s.code, s.avg_service_seconds,
              (select count(*)::int from tickets t where t.service_id = s.id and t.status = 'WAITING') as waiting,
              (select count(*)::int from counters c
                 join counter_services cs on cs.counter_id = c.id
                where cs.service_id = s.id and c.status = 'ONLINE') as online_counters
         from services s
        where s.branch_id = $1 and s.is_active
        order by s.code`,
      [branchId]
    ),
    q<any>(
      `select c.id, c.name, c.code, c.status, c.last_heartbeat_at,
              t.id as cur_id, t.code as cur_code, t.number as cur_number, t.status as cur_status,
              t.priority as cur_priority, t.started_at as cur_started
         from counters c
         left join tickets t on t.id = c.current_ticket_id
        where c.branch_id = $1
        order by c.code`,
      [branchId]
    ),
    q<any>(
      `select t.id, t.service_id, t.code, t.number, t.priority, t.created_at
         from tickets t
        where t.branch_id = $1 and t.status = 'WAITING'
        order by t.service_id, t.created_at asc
        limit 400`,
      [branchId]
    ),
    q<any>(
      `select e.created_at, e.payload, t.code, t.number
         from ticket_events e left join tickets t on t.id = e.ticket_id
        where e.branch_id = $1 and e.type = 'called'
        order by e.created_at desc limit 6`,
      [branchId]
    ),
    one<any>(
      `select count(*)::int as total,
              count(*) filter (where status in ('WAITING','CALLED','SERVING'))::int as open,
              count(*) filter (where status = 'DONE')::int as done,
              count(*) filter (where status = 'NO_SHOW')::int as no_show,
              coalesce(round(avg(wait_seconds))::int, 0) as avg_wait_seconds,
              coalesce(percentile_disc(0.95) within group (order by wait_seconds)::int, 0) as p95_wait_seconds,
              coalesce(round(avg(service_seconds))::int, 0) as avg_service_seconds
         from tickets
        where branch_id = $1 and business_date = dawr_business_date('Africa/Cairo')`,
      [branchId]
    ),
    q<any>(
      "select id, code, number, service_id from tickets where branch_id = $1 and status = 'NO_SHOW' and business_date = dawr_business_date('Africa/Cairo') order by created_at desc limit 10",
      [branchId]
    )
  ])

  const queues: Snapshot['queues'] = {}
  for (const s of services) queues[String(s.id)] = []
  const now = Date.now()
  for (const t of waiting) {
    const bucket = queues[String(t.service_id)]
    if (!bucket) continue
    bucket.push({
      code: t.code,
      number: t.number,
      priority: t.priority,
      wait_seconds: Math.max(0, Math.floor((now - new Date(t.created_at).getTime()) / 1000)),
      service_id: t.service_id
    })
  }

  const svcById = new Map<number, any>(services.map((s: any) => [s.id, s]))
  const countersOut = counters.map((c: any) => {
    return {
      id: c.id,
      name: c.name,
      code: c.code,
      status: c.status,
      last_heartbeat_at: c.last_heartbeat_at,
      current: c.cur_id
        ? {
            id: c.cur_id,
            code: c.cur_code,
            number: c.cur_number,
            status: c.cur_status,
            priority: c.cur_priority,
            started_at: c.cur_started
          }
        : null,
      next: [] as { code: string; number: number; priority: number }[]
    }
  })

  const countersForService = await q<{ counter_id: number; service_id: number }>(
    'select cs.counter_id, cs.service_id from counter_services cs join counters c on c.id = cs.counter_id where c.branch_id = $1',
    [branchId]
  )
  const svcOfCounter = new Map<number, number[]>()
  for (const row of countersForService) {
    const list = svcOfCounter.get(row.counter_id) ?? []
    list.push(row.service_id)
    svcOfCounter.set(row.counter_id, list)
  }
  for (const counter of countersOut) {
    const svcIds = svcOfCounter.get(counter.id) ?? []
    const pool: (ScoreInput & { code: string; service_id: number })[] = []
    for (const id of svcIds) {
      for (const t of waiting.filter((w: any) => w.service_id === id)) {
        const svc = svcById.get(id)
        pool.push({
          code: t.code,
          number: t.number,
          priority: t.priority,
          created_at: t.created_at,
          aging_seconds: svc?.aging_seconds ?? 300,
          service_id: id
        })
      }
    }
    counter.next = rankTickets(pool)
      .slice(0, 3)
      .map((t) => ({ code: t.code, number: t.number, priority: t.priority }))
  }

  return {
    ts: Date.now(),
    branch: branch ?? { id: branchId, name: '', code: '' },
    services: services.map((s: any) => {
      const perCounter = Math.max(1, s.online_counters)
      const eta = Math.ceil((s.waiting / perCounter) * (s.avg_service_seconds / 60))
      return { ...s, eta_minutes: eta }
    }),
    counters: countersOut,
    queues,
    no_shows: noShows.map((t: any) => ({ id: t.id, code: t.code, number: t.number, service_id: t.service_id })),
    recent_calls: calls.map((c: any) => ({
      code: c.code,
      number: c.number,
      counter: c.payload?.counter ?? '',
      at: c.created_at
    })),
    stats: stats ?? {
      total: 0,
      open: 0,
      done: 0,
      no_show: 0,
      avg_wait_seconds: 0,
      p95_wait_seconds: 0,
      avg_service_seconds: 0
    }
  }
}

export async function ticketView(token: string) {
  const ticket = await one<any>(
    `select t.*, s.name as service_name, s.code as service_code, s.aging_seconds, s.avg_service_seconds,
            b.name as branch_name, c.name as counter_name
       from tickets t
       join services s on s.id = t.service_id
       join branches b on b.id = t.branch_id
       left join counters c on c.id = t.counter_id
      where t.token = $1`,
    [token]
  )
  if (!ticket) return null

  let position = 0
  let etaMinutes = 0
  if (ticket.status === 'WAITING') {
    const waiting = await q<any>(
      "select tickets.id, tickets.number, tickets.priority, tickets.created_at, services.aging_seconds from tickets join services on services.id = tickets.service_id where tickets.service_id = $1 and tickets.status = 'WAITING' order by tickets.created_at asc limit 500",
      [ticket.service_id]
    )
    const ranked = rankTickets(waiting)
    const idx = ranked.findIndex((t) => t.id === ticket.id)
    position = idx >= 0 ? idx + 1 : ranked.length + 1
    const online = await one<any>(
      "select count(*)::int as n from counters c join counter_services cs on cs.counter_id = c.id where cs.service_id = $1 and c.status = 'ONLINE'",
      [ticket.service_id]
    )
    const perCounter = Math.max(1, online?.n ?? 1)
    etaMinutes = Math.ceil((position / perCounter) * (ticket.avg_service_seconds / 60))
  }

  return {
    ticket: {
      id: ticket.id,
      code: ticket.code,
      token: ticket.token,
      number: ticket.number,
      status: ticket.status,
      priority: ticket.priority,
      priority_reason: ticket.priority_reason,
      source: ticket.source,
      guest_name: ticket.guest_name,
      created_at: ticket.created_at,
      called_at: ticket.called_at,
      started_at: ticket.started_at,
      ended_at: ticket.ended_at,
      wait_seconds: ticket.wait_seconds,
      service_seconds: ticket.service_seconds,
      recall_count: ticket.recall_count,
      note: ticket.note
    },
    service: { id: ticket.service_id, name: ticket.service_name, code: ticket.service_code },
    branch: { id: ticket.branch_id, name: ticket.branch_name },
    counter: ticket.counter_name,
    position,
    eta_minutes: etaMinutes
  }
}

export async function adminStats(branchId: number) {
  const [today, hourly, perService, counters, recent] = await Promise.all([
    one<any>(
      `select count(*)::int as total,
              count(*) filter (where status in ('WAITING','CALLED','SERVING'))::int as open,
              count(*) filter (where status = 'DONE')::int as done,
              count(*) filter (where status = 'NO_SHOW')::int as no_show,
              count(*) filter (where source = 'KIOSK')::int as kiosk,
              count(*) filter (where source = 'MOBILE' or source = 'WEB')::int as mobile,
              coalesce(round(avg(wait_seconds))::int,0) as avg_wait_seconds,
              coalesce(percentile_disc(0.95) within group (order by wait_seconds)::int,0) as p95_wait_seconds,
              coalesce(max(wait_seconds),0) as max_wait_seconds,
              coalesce(round(avg(service_seconds))::int,0) as avg_service_seconds
         from tickets where branch_id = $1 and business_date = dawr_business_date('Africa/Cairo')`,
      [branchId]
    ),
    q<any>(
      `select extract(hour from created_at at time zone 'Africa/Cairo')::int as hour, count(*)::int as n
         from tickets where branch_id = $1 and business_date = dawr_business_date('Africa/Cairo')
        group by 1 order by 1`,
      [branchId]
    ),
    q<any>(
      `select s.id, s.name, s.code, s.avg_service_seconds,
              count(t.id)::int as total,
              count(t.id) filter (where t.status = 'DONE')::int as done,
              count(t.id) filter (where t.status = 'NO_SHOW')::int as no_show,
              coalesce(round(avg(t.wait_seconds))::int,0) as avg_wait,
              coalesce(percentile_disc(0.95) within group (order by t.wait_seconds)::int,0) as p95_wait
         from services s left join tickets t on t.service_id = s.id and t.business_date = dawr_business_date('Africa/Cairo')
        where s.branch_id = $1
        group by s.id order by s.code`,
      [branchId]
    ),
    q<any>(
      `select c.id, c.name, c.status, c.last_heartbeat_at, u.name as employee,
              (select count(*)::int from tickets t where t.counter_id = c.id and t.status = 'DONE'
                 and t.business_date = dawr_business_date('Africa/Cairo')) as served
         from counters c left join users u on u.id = c.current_user_id
        where c.branch_id = $1 order by c.code`,
      [branchId]
    ),
    q<any>(
      `select t.code, t.status, t.created_at, t.called_at, t.ended_at, t.wait_seconds, t.service_seconds,
              s.name as service
         from tickets t join services s on s.id = t.service_id
        where t.branch_id = $1 and t.business_date = dawr_business_date('Africa/Cairo')
        order by t.created_at desc limit 15`,
      [branchId]
    )
  ])
  return { today, hourly, perService, counters, recent }
}
