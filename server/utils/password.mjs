import { randomBytes, scrypt as scryptCallback, timingSafeEqual, createHash } from 'node:crypto'
import { promisify } from 'node:util'

const scrypt = promisify(scryptCallback)
const COST = 16384
const BLOCK_SIZE = 8
const PARALLELIZATION = 1
const KEY_LENGTH = 64
const PREFIX = 'scrypt'

/** Hash seguro de contraseña con scrypt y salt aleatorio por usuario. */
export async function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 10) {
    throw new Error('La contraseña debe tener al menos 10 caracteres.')
  }
  const salt = randomBytes(16)
  const derivada = await scrypt(password, salt, KEY_LENGTH, {
    N: COST,
    r: BLOCK_SIZE,
    p: PARALLELIZATION,
    maxmem: 64 * 1024 * 1024
  })
  return `${PREFIX}$N=${COST}$r=${BLOCK_SIZE}$p=${PARALLELIZATION}$${salt.toString('hex')}$${derivada.toString('hex')}`
}

/** Verificación en tiempo constante. Devuelve false si el formato es inválido. */
export async function verifyPassword(password, almacenado) {
  try {
    const partes = String(almacenado).split('$')
    if (partes.length !== 6 || partes[0] !== PREFIX) return false
    const parametros = Object.fromEntries(
      [partes[1], partes[2], partes[3]].map((p) => {
        const [clave, valor] = p.split('=')
        return [clave, Number(valor)]
      })
    )
    if (parametros.N !== COST || parametros.r !== BLOCK_SIZE || parametros.p !== PARALLELIZATION) return false
    const salt = Buffer.from(partes[4], 'hex')
    const esperada = Buffer.from(partes[5], 'hex')
    if (salt.length !== 16 || esperada.length !== KEY_LENGTH) return false
    const derivada = await scrypt(password, salt, esperada.length, {
      N: COST,
      r: BLOCK_SIZE,
      p: PARALLELIZATION,
      maxmem: 64 * 1024 * 1024
    })
    return timingSafeEqual(derivada, esperada)
  } catch {
    return false
  }
}

/** El token en claro nunca se persiste; solo su SHA-256. */
export function hashToken(token) {
  return createHash('sha256').update(token).digest('hex')
}

export function randomToken(bytes = 32) {
  return randomBytes(bytes).toString('base64url')
}
