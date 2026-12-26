import { Pool, type PoolClient, type QueryResultRow } from 'pg'

const url = process.env.DATABASE_URL ?? ''
const remote = !!url && !/127\.0\.0\.1|localhost/.test(url)

const globalForDb = globalThis as unknown as { __dawrPool?: Pool }

export const pool =
  globalForDb.__dawrPool ??
  new Pool({
    connectionString: url,
    max: Number(process.env.PG_POOL_MAX ?? 20),
    ssl: remote ? { rejectUnauthorized: false } : undefined,
    idleTimeoutMillis: 20000,
    connectionTimeoutMillis: 30000
  })

if (process.env.NODE_ENV !== 'production') globalForDb.__dawrPool = pool

export async function q<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<T[]> {
  const res = await pool.query<T>(text, params as never)
  return res.rows
}

export async function one<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<T | null> {
  const rows = await q<T>(text, params)
  return rows[0] ?? null
}

export async function withTx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect()
  try {
    await client.query('begin')
    const out = await fn(client)
    await client.query('commit')
    return out
  } catch (err) {
    try {
      await client.query('rollback')
    } catch {}
    throw err
  } finally {
    client.release()
  }
}
