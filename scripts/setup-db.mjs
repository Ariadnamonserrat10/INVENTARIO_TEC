import pg from 'pg'
import { loadEnv, required } from './lib/env.mjs'

loadEnv()
const adminUrl = required('PGADMIN_URL')
const password = required('SIGAI_DB_PASSWORD')
const nombreRol = 'sigai'
const nombreBase = 'sigai'
const passwordLiteral = password.replace(/'/g, "''")

const client = new pg.Client({ connectionString: adminUrl })

try {
  await client.connect()
  const rol = await client.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [nombreRol])
  if (!rol.rowCount) {
    await client.query(`CREATE ROLE ${nombreRol} LOGIN PASSWORD '${passwordLiteral}'`)
    console.log(`[+] Rol ${nombreRol} creado`)
  } else {
    console.log(`[=] Rol ${nombreRol} ya existe (su contraseña no se modifica)`)
  }

  const base = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [nombreBase])
  if (!base.rowCount) {
    await client.query(`CREATE DATABASE ${nombreBase} OWNER ${nombreRol}`)
    console.log(`[+] Base de datos ${nombreBase} creada`)
  } else {
    console.log(`[=] Base de datos ${nombreBase} ya existe`)
  }
} finally {
  await client.end()
}
