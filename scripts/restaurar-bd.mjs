import { spawnSync } from 'node:child_process'
import { createInterface } from 'node:readline/promises'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import pg from 'pg'
import { cadenaConexionBase } from './lib/configuracion.mjs'
import { loadEnv } from './lib/env.mjs'

loadEnv()

/**
 * Restaura un respaldo .dump sobre la base configurada en .env.
 * Se usa al trasladar el sistema a la máquina que será el maestro nuevo.
 * Exige confirmación explícita porque reemplaza el contenido actual.
 */
function buscarPgRestore() {
  if (process.env.PG_RESTORE && existsSync(process.env.PG_RESTORE)) return process.env.PG_RESTORE

  const comando = process.platform === 'win32' ? 'where' : 'which'
  const enPath = spawnSync(comando, ['pg_restore'], { encoding: 'utf8' })
  if (enPath.status === 0) {
    const ruta = enPath.stdout.split(/\r?\n/).map((linea) => linea.trim()).find(Boolean)
    if (ruta && existsSync(ruta)) return ruta
  }

  if (process.platform === 'win32') {
    const raiz = join(process.env.ProgramFiles ?? 'C:\\Program Files', 'PostgreSQL')
    if (existsSync(raiz)) {
      const versiones = readdirSync(raiz)
        .filter((nombre) => /^\d+/.test(nombre))
        .sort((a, b) => Number.parseInt(b, 10) - Number.parseInt(a, 10))
      for (const version of versiones) {
        const candidato = join(raiz, version, 'bin', 'pg_restore.exe')
        if (existsSync(candidato)) return candidato
      }
    }
  }

  for (const candidato of ['/usr/bin/pg_restore', '/usr/local/bin/pg_restore', '/opt/homebrew/bin/pg_restore']) {
    if (existsSync(candidato)) return candidato
  }

  throw new Error(
    'No se encontró pg_restore. Instala las herramientas de PostgreSQL o define PG_RESTORE con la ruta completa.'
  )
}

function respaldoPorOmision() {
  const carpeta = resolve(process.cwd(), 'respaldos')
  if (!existsSync(carpeta)) return ''
  const archivos = readdirSync(carpeta)
    .filter((nombre) => nombre.toLowerCase().endsWith('.dump'))
    .map((nombre) => join(carpeta, nombre))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)
  return archivos[0] ?? ''
}

async function confirmar(archivo) {
  if (process.argv.includes('--confirmar')) return
  if (!process.stdin.isTTY) {
    throw new Error('Sin terminal interactiva usa --confirmar para restaurar la base.')
  }
  const interfaz = createInterface({ input: process.stdin, output: process.stdout })
  try {
    console.log(`\n  Se reemplazará el contenido de la base con: ${archivo}`)
    console.log('  Los datos actuales de esta máquina se perderán.')
    const respuesta = await interfaz.question('  Escribe RESTAURAR para continuar: ')
    if (respuesta.trim().toUpperCase() !== 'RESTAURAR') throw new Error('Restauración cancelada.')
  } finally {
    interfaz.close()
  }
}

const argumento = process.argv.slice(2).find((valor) => !valor.startsWith('--'))
const archivo = argumento ? resolve(argumento) : respaldoPorOmision()

if (!archivo || !existsSync(archivo)) {
  throw new Error('No se encontró el archivo .dump. Copia el respaldo a respaldos\\ o indica la ruta completa.')
}

const connectionString = cadenaConexionBase()
if (!connectionString) {
  throw new Error('Falta configurar la base. Ejecuta primero INSTALAR.cmd en esta máquina.')
}

await confirmar(archivo)

const pgRestore = buscarPgRestore()
const url = new URL(connectionString)
const password = decodeURIComponent(url.password)
url.password = ''
const urlVisible = url.toString().replace(/:\/\/([^:@/]+)@/, '://$1:***@')

console.log(`\n[+] pg_restore: ${pgRestore}`)
console.log(`[+] Respaldo:   ${archivo}`)
console.log(`[+] Base:       ${urlVisible}`)

// Cierra conexiones abiertas (por ejemplo, el servidor SIGAI) para poder limpiar.
const cliente = new pg.Client({ connectionString })
await cliente.connect()
try {
  await cliente.query(
    `SELECT pg_terminate_backend(pid)
       FROM pg_stat_activity
      WHERE datname = current_database()
        AND pid <> pg_backend_pid()`
  )
} finally {
  await cliente.end()
}

const resultado = spawnSync(
  pgRestore,
  [
    '--clean',
    '--if-exists',
    '--no-owner',
    '--no-privileges',
    '--single-transaction',
    '--dbname', url.toString(),
    archivo
  ],
  {
    stdio: 'inherit',
    env: { ...process.env, PGPASSWORD: password, PGCONNECT_TIMEOUT: process.env.PGCONNECT_TIMEOUT ?? '15' }
  }
)

if (resultado.error) throw resultado.error
if (resultado.status !== 0) {
  throw new Error(`pg_restore falló con código ${resultado.status ?? 'desconocido'}.`)
}

const verificacion = new pg.Client({ connectionString })
await verificacion.connect()
try {
  const { rows } = await verificacion.query(
    `SELECT
       (SELECT count(*) FROM usuarios) AS usuarios,
       (SELECT count(*) FROM inventario) AS inventario,
       (SELECT count(*) FROM sesiones) AS sesiones,
       (SELECT count(*) FROM auditoria) AS auditoria,
       (SELECT count(*) FROM roles) AS roles,
       (SELECT count(*) FROM permisos) AS permisos,
       (SELECT nombre_usuario FROM usuarios WHERE lower(nombre_usuario) = 'superadmin') AS superadmin`
  )
  const datos = rows[0]
  console.log('\n[+] Restauración terminada.')
  console.log(`    Usuarios: ${datos.usuarios} · superadmin: ${datos.superadmin ?? '(no encontrado)'}`)
  console.log(`    Roles: ${datos.roles} · permisos: ${datos.permisos}`)
  console.log(`    Inventario: ${datos.inventario} · sesiones: ${datos.sesiones} · auditoría: ${datos.auditoria}`)
  console.log('\n    Ejecuta INICIAR.cmd para levantar el sistema en esta máquina.')
} finally {
  await verificacion.end()
}
