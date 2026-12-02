import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { cadenaConexionBase } from './lib/configuracion.mjs'
import { loadEnv } from './lib/env.mjs'

loadEnv()

/**
 * Exporta la base a respaldos/ en dos formatos:
 *   - .dump  copia binaria comprimida, restaurable con pg_restore
 *   - .sql   volcado legible, restaurable con psql
 * Busca pg_dump en PATH, en Program Files (Windows) o en PG_DUMP.
 */
function buscarPgDump() {
  if (process.env.PG_DUMP && existsSync(process.env.PG_DUMP)) return process.env.PG_DUMP

  const comando = process.platform === 'win32' ? 'where' : 'which'
  const enPath = spawnSync(comando, ['pg_dump'], { encoding: 'utf8' })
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
        const candidato = join(raiz, version, 'bin', 'pg_dump.exe')
        if (existsSync(candidato)) return candidato
      }
    }
  }

  for (const candidato of ['/usr/bin/pg_dump', '/usr/local/bin/pg_dump', '/opt/homebrew/bin/pg_dump']) {
    if (existsSync(candidato)) return candidato
  }

  throw new Error(
    'No se encontró pg_dump. Instala las herramientas de PostgreSQL o define PG_DUMP con la ruta completa.'
  )
}

function marcaTiempo() {
  const ahora = new Date()
  const dos = (valor) => String(valor).padStart(2, '0')
  return `${ahora.getFullYear()}${dos(ahora.getMonth() + 1)}${dos(ahora.getDate())}-${dos(ahora.getHours())}${dos(ahora.getMinutes())}${dos(ahora.getSeconds())}`
}

function urlSinPassword(cadena) {
  const url = new URL(cadena)
  const password = decodeURIComponent(url.password)
  url.password = ''
  return { url: url.toString(), password }
}

const connectionString = cadenaConexionBase()
if (!connectionString) {
  throw new Error('Falta configurar la base. Ejecuta npm run preparar:instalacion primero.')
}

const pgDump = buscarPgDump()
const carpeta = resolve(process.cwd(), 'respaldos')
mkdirSync(carpeta, { recursive: true })

const marca = marcaTiempo()
const { url, password } = urlSinPassword(connectionString)
const entorno = {
  ...process.env,
  PGPASSWORD: password,
  PGCONNECT_TIMEOUT: process.env.PGCONNECT_TIMEOUT ?? '15'
}

function volcar(formato, extension, etiqueta) {
  const archivo = join(carpeta, `sigai-${marca}.${extension}`)
  console.log(`\n==> ${etiqueta}`)
  const resultado = spawnSync(
    pgDump,
    [
      '--format', formato,
      '--no-owner',
      '--no-privileges',
      '--file', archivo,
      '--dbname', url
    ],
    { stdio: 'inherit', env: entorno }
  )

  if (resultado.error) throw resultado.error
  if (resultado.status !== 0) {
    throw new Error(`pg_dump falló con código ${resultado.status ?? 'desconocido'} al generar ${archivo}`)
  }

  const bytes = statSync(archivo).size
  if (bytes < 512) {
    throw new Error(`El archivo ${archivo} quedó vacío o incompleto (${bytes} bytes).`)
  }

  const hash = createHash('sha256').update(readFileSync(archivo)).digest('hex')
  console.log(`[+] ${archivo}`)
  console.log(`    ${(bytes / 1024).toFixed(1)} KB · sha256 ${hash.slice(0, 16)}…`)
  return archivo
}

console.log(`[+] pg_dump: ${pgDump}`)
const binario = volcar('custom', 'dump', 'Copia binaria (pg_restore)')
const texto = volcar('plain', 'sql', 'Volcado legible (psql)')

const urlVisible = url.replace(/:\/\/([^:@/]+)@/, '://$1:***@')
console.log('\n[+] Exportación terminada.')
console.log(`    Carpeta: ${carpeta}`)
console.log(`    Binario: ${binario}`)
console.log(`    SQL:     ${texto}`)
console.log('\n    Restaurar la copia binaria:')
console.log(`    pg_restore --clean --if-exists --no-owner --dbname "${urlVisible}" "${binario}"`)
console.log('    Restaurar el volcado SQL:')
console.log(`    psql "${urlVisible}" -f "${texto}"`)
