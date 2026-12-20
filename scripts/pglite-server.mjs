/**
 * Local Postgres for development, without installing Postgres.
 * PGlite runs a real Postgres (WASM) and exposes it over the wire protocol.
 */
import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'

const port = Number(process.env.PGLITE_PORT ?? 55432)
const dir = process.env.PGLITE_DIR ?? '/tmp/dawr-pgdata'

const db = await PGlite.create({ dataDir: dir })
const server = new PGLiteSocketServer({ db, port, host: '127.0.0.1', maxConnections: 20 })
await server.start()
console.log('PGlite (Postgres) listening on 127.0.0.1:' + port + ' dir=' + dir)
