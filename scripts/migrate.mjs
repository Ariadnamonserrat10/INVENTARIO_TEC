import { readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve, join } from 'node:path'
import pg from 'pg'
import { loadEnv, required } from './lib/env.mjs'

loadEnv()
const connectionString = required('DATABASE_URL')
const dir = resolve(process.cwd(), 'server/db/migrations')
const archivos = readdirSync(dir).filter((a) => /^\d+_.*\.sql$/.test(a)).sort()
const client = new pg.Client({ connectionString })

try {
  await client.connect()
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version text PRIMARY KEY,
      nombre text NOT NULL,
      checksum text NOT NULL,
      aplicada_en timestamptz NOT NULL DEFAULT now()
    )
  `)

  for (const archivo of archivos) {
    const ruta = join(dir, archivo)
    const sql = readFileSync(ruta, 'utf8')
    const version = archivo.split('_')[0]
    const checksum = createHash('sha256').update(sql).digest('hex')
    const previa = await client.query('SELECT checksum FROM schema_migrations WHERE version = $1', [version])

    if (previa.rowCount) {
      if (previa.rows[0].checksum !== checksum) {
        throw new Error(`La migración ${archivo} cambió después de aplicarse. Crea una nueva migración correctiva.`)
      }
      console.log(`[=] ${archivo} ya aplicada`)
      continue
    }

    await client.query('BEGIN')
    try {
      await client.query(sql)
      await client.query(
        'INSERT INTO schema_migrations (version, nombre, checksum) VALUES ($1, $2, $3)',
        [version, archivo, checksum]
      )
      await client.query('COMMIT')
      console.log(`[+] ${archivo} aplicada`)
    } catch (error) {
      await client.query('ROLLBACK')
      throw new Error(`Falló ${archivo}: ${error.message}`)
    }
  }
  console.log('Migraciones completadas.')
} finally {
  await client.end()
}
