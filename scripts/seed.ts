/**
 * Demo data: one branch, four services, four counters, demo users and a day of tickets.
 * Safe to re-run: it refreshes the demo tickets instead of duplicating them.
 */
import { randomBytes, scryptSync } from 'node:crypto'
import { Client } from 'pg'

function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex')
  return 'scrypt$' + salt + '$' + scryptSync(password, salt, 64).toString('hex')
}

const PASSWORD = 'Dawr12345'

async function main() {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is not set')
  const client = new Client({
    connectionString: url,
    ssl: /localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: false }
  })
  await client.connect()
  await client.query('begin')

  const branch = (
    await client.query(
      "insert into branches (name, code, address) values ('فرع جامعة الإسكندرية', 'ALX', 'الشاطبي، الإسكندرية') on conflict (code) do update set name = excluded.name returning id"
    )
  ).rows[0].id

  const services = [
    { code: 'A', name: 'شؤون الطلاب', desc: 'تسجيل، إثبات قيد، شهادات', avg: 240 },
    { code: 'B', name: 'العيادة', desc: 'كشف عام وتمريض', avg: 300 },
    { code: 'C', name: 'المعامل', desc: 'معمل شبكات ومعمل برمجة', avg: 420 },
    { code: 'D', name: 'المكتبة', desc: 'استعارة وإرجاع كتب', avg: 120 }
  ]
  const serviceIds: Record<string, number> = {}
  for (const s of services) {
    const row = (
      await client.query(
        'insert into services (branch_id, name, code, description, avg_service_seconds) values ($1,$2,$3,$4,$5) on conflict (branch_id, code) do update set name = excluded.name, description = excluded.description returning id',
        [branch, s.name, s.code, s.desc, s.avg]
      )
    ).rows[0]
    serviceIds[s.code] = row.id
  }

  const counters = [
    { code: 'C1', name: 'شباك 1', services: ['A', 'B'] },
    { code: 'C2', name: 'شباك 2', services: ['A', 'B'] },
    { code: 'C3', name: 'شباك 3', services: ['C'] },
    { code: 'C4', name: 'شباك 4', services: ['D'] }
  ]
  for (const c of counters) {
    const row = (
      await client.query(
        "insert into counters (branch_id, name, code, status, last_heartbeat_at) values ($1,$2,$3,'ONLINE', now()) on conflict (branch_id, code) do update set name = excluded.name, status = 'ONLINE', current_ticket_id = null, last_heartbeat_at = now() returning id",
        [branch, c.name, c.code]
      )
    ).rows[0]
    await client.query('delete from counter_services where counter_id = $1', [row.id])
    for (const code of c.services) {
      await client.query('insert into counter_services (counter_id, service_id) values ($1,$2)', [row.id, serviceIds[code]])
    }
  }

  const users = [
    { email: 'admin@dawr.app', name: 'أدمن النظام', role: 'ADMIN' },
    { email: 'manager@dawr.app', name: 'مدير الفرع', role: 'BRANCH_MANAGER' },
    { email: 'employee@dawr.app', name: 'موظف شباك 1', role: 'EMPLOYEE' },
    { email: 'employee2@dawr.app', name: 'موظف شباك 2', role: 'EMPLOYEE' },
    { email: 'student@dawr.app', name: 'طالب ديمو', role: 'STUDENT' }
  ]
  const passwordHash = hashPassword(PASSWORD)
  for (const u of users) {
    await client.query(
      'insert into users (branch_id, name, email, password_hash, role) values ($1,$2,$3,$4,$5) on conflict (email) do update set name = excluded.name, password_hash = excluded.password_hash, role = excluded.role, branch_id = excluded.branch_id',
      [branch, u.name, u.email, passwordHash, u.role]
    )
  }
  await client.query("update counters set current_user_id = (select id from users where email='employee@dawr.app') where code = 'C1'")
  await client.query("update counters set current_user_id = (select id from users where email='employee2@dawr.app') where code = 'C2'")

  await client.query('delete from ticket_events where branch_id = $1', [branch])
  await client.query('delete from tickets where branch_id = $1', [branch])
  await client.query('delete from service_daily where service_id = any($1::int[])', [Object.values(serviceIds)])

  const day = (await client.query("select dawr_business_date('Africa/Cairo') as d")).rows[0].d
  const now = new Date()
  const numbers: Record<string, number> = { A: 0, B: 0, C: 0, D: 0 }

  async function insertTicket(opts: {
    service: string
    createdAt: Date
    status: string
    waitSeconds?: number
    serviceSeconds?: number
    priority?: number
    source?: string
    name?: string
  }) {
    numbers[opts.service] += 1
    const number = numbers[opts.service]
    const code = opts.service + '-' + String(number).padStart(3, '0')
    const token = randomBytes(6).toString('hex')
    const created = opts.createdAt
    const called = opts.status === 'WAITING' ? null : new Date(created.getTime() + (opts.waitSeconds ?? 300) * 1000)
    const started = ['SERVING', 'DONE'].includes(opts.status) ? called : null
    const ended = opts.status === 'DONE' ? new Date((started ?? created).getTime() + (opts.serviceSeconds ?? 240) * 1000) : null
    await client.query(
      'insert into tickets (branch_id, service_id, business_date, number, code, token, status, priority, source, guest_name, created_at, called_at, started_at, ended_at, wait_seconds, service_seconds, priority_reason) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)',
      [
        branch,
        serviceIds[opts.service],
        day,
        number,
        code,
        token,
        opts.status,
        opts.priority ?? 0,
        opts.source ?? 'KIOSK',
        opts.name ?? null,
        created,
        called,
        started,
        ended,
        opts.status === 'WAITING' ? null : opts.waitSeconds ?? 300,
        opts.status === 'DONE' ? opts.serviceSeconds ?? 240 : null,
        opts.priority ? 'حالة خاصة' : null
      ]
    )
    return code
  }

  const hours = [9, 10, 11, 12, 13, 14]
  for (const h of hours) {
    for (const svc of Object.keys(serviceIds)) {
      const count = svc === 'A' ? 4 : svc === 'B' ? 3 : 2
      for (let i = 0; i < count; i++) {
        const created = new Date(now)
        created.setHours(h, 5 + i * 11, 0, 0)
        if (created > now) continue
        await insertTicket({
          service: svc,
          createdAt: created,
          status: 'DONE',
          waitSeconds: 180 + Math.floor(Math.random() * 900),
          serviceSeconds: 120 + Math.floor(Math.random() * 420),
          source: i % 2 === 0 ? 'KIOSK' : 'MOBILE'
        })
      }
    }
  }

  for (const svc of ['A', 'B']) {
    const created = new Date(now.getTime() - 95 * 60 * 1000)
    await insertTicket({ service: svc, createdAt: created, status: 'NO_SHOW', waitSeconds: 240 })
  }

  const queue = [
    { service: 'A', mins: 26, priority: 0 },
    { service: 'A', mins: 18, priority: 20 },
    { service: 'A', mins: 11, priority: 0 },
    { service: 'A', mins: 4, priority: 0 },
    { service: 'B', mins: 22, priority: 0 },
    { service: 'B', mins: 9, priority: 40 },
    { service: 'C', mins: 15, priority: 0 },
    { service: 'D', mins: 6, priority: 0 }
  ]
  for (const q of queue) {
    await insertTicket({
      service: q.service,
      createdAt: new Date(now.getTime() - q.mins * 60 * 1000),
      status: 'WAITING',
      priority: q.priority,
      source: 'MOBILE'
    })
  }

  for (const [code, id] of Object.entries(serviceIds)) {
    await client.query(
      'insert into service_daily (service_id, business_date, last_number) values ($1,$2,$3) on conflict (service_id, business_date) do update set last_number = excluded.last_number',
      [id, day, numbers[code]]
    )
  }

  await client.query('commit')

  const summary = await client.query(
    "select count(*)::int as n, count(*) filter (where status='WAITING')::int as waiting from tickets where branch_id = $1",
    [branch]
  )
  console.log('seeded branch', branch, summary.rows[0])
  await client.end()
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
