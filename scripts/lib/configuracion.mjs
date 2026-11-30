import { createServer } from 'node:net'
import { hostname, networkInterfaces } from 'node:os'
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadEnv } from './env.mjs'

const PLACEHOLDERS = [/CAMBIAR/i, /TU_PASSWORD/i, /^$/]

export function esValorUtil(valor) {
  return typeof valor === 'string' && !PLACEHOLDERS.some((patron) => patron.test(valor.trim()))
}

/**
 * Cadena de conexión portable.
 *
 * La base de datos del instalador corre en la misma máquina que el servidor,
 * por eso el host por omisión es loopback: cambiar de red o de IP no afecta
 * esta configuración. Solo se usa otro host si se define explícitamente
 * SIGAI_DB_HOST para una instalación centralizada.
 */
export function cadenaConexionBase() {
  loadEnv()
  const externa = process.env.SIGAI_DATABASE_URL || process.env.DATABASE_URL
  if (esValorUtil(externa)) return externa.trim()

  const password = process.env.SIGAI_DB_PASSWORD
  if (!esValorUtil(password)) return ''

  const usuario = esValorUtil(process.env.SIGAI_DB_USER) ? process.env.SIGAI_DB_USER.trim() : 'sigai'
  const host = esValorUtil(process.env.SIGAI_DB_HOST) ? process.env.SIGAI_DB_HOST.trim() : '127.0.0.1'
  const puerto = esValorUtil(process.env.SIGAI_DB_PORT) ? process.env.SIGAI_DB_PORT.trim() : '5432'
  const nombre = esValorUtil(process.env.SIGAI_DB_NAME) ? process.env.SIGAI_DB_NAME.trim() : 'sigai'

  return `postgresql://${encodeURIComponent(usuario)}:${encodeURIComponent(password.trim())}@${host}:${puerto}/${nombre}`
}

/** Direcciones IPv4 de la red actual. Se muestran, nunca se escriben en .env. */
export function direccionesRed() {
  return Object.values(networkInterfaces())
    .flat()
    .filter((item) => item?.family === 'IPv4' && !item.internal)
    .map((item) => item.address)
}

export function nombreEquipo() {
  return hostname()
}

function puertoLibre(puerto, host) {
  return new Promise((resolver) => {
    const servidor = createServer()
    servidor.once('error', () => resolver(false))
    servidor.listen({ port: puerto, host, exclusive: true }, () => {
      servidor.close(() => resolver(true))
    })
  })
}

/** Elige el primer puerto disponible para no depender de un puerto fijo. */
export async function puertoDisponible(preferido = 3001, host = '0.0.0.0') {
  const inicio = Number.isInteger(preferido) && preferido > 0 ? preferido : 3001
  for (let puerto = inicio; puerto < inicio + 50; puerto += 1) {
    if (await puertoLibre(puerto, host)) return puerto
  }
  throw new Error(`No se encontró un puerto libre entre ${inicio} y ${inicio + 49}.`)
}

export function claveAleatoria(longitud = 24) {
  return randomBytes(longitud).toString('base64url')
}

export function passwordSeguro() {
  return `Sg${claveAleatoria(18)}A1!`
}

/** Actualiza .env conservando comentarios y claves que no se tocan. */
export function escribirEnv(cambios) {
  const ruta = resolve(process.cwd(), '.env')
  const original = existsSync(ruta) ? readFileSync(ruta, 'utf8') : ''
  const lineas = original.split(/\r?\n/)
  const vistas = new Set()
  const salida = lineas.map((linea) => {
    const coincidencia = linea.match(/^\s*([A-Z0-9_]+)\s*=/i)
    if (!coincidencia) return linea
    const clave = coincidencia[1]
    if (!(clave in cambios)) return linea
    vistas.add(clave)
    return `${clave}=${cambios[clave]}`
  })
  for (const [clave, valor] of Object.entries(cambios)) {
    if (!vistas.has(clave)) salida.push(`${clave}=${valor}`)
  }
  writeFileSync(ruta, `${salida.join('\n').replace(/\n+$/, '')}\n`, 'utf8')
  return ruta
}
