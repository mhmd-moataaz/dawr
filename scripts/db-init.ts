/**
 * Create the schema.  npm run db:init -- --reset  (reset drops everything first)
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Client } from 'pg'

async function main() {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is not set')
  const client = new Client({
    connectionString: url,
    ssl: /localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: false }
  })
  await client.connect()
  if (process.argv.includes('--reset')) {
    console.log('resetting...')
    await client.query(readFileSync(join(process.cwd(), 'db/reset.sql'), 'utf8'))
  }
  await client.query(readFileSync(join(process.cwd(), 'db/schema.sql'), 'utf8'))
  console.log('schema ready')
  await client.end()
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
