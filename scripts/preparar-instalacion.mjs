import { createInterface } from 'node:readline/promises'
import {
  cadenaConexionBase, direccionesRed, esValorUtil, nombreEquipo,
  passwordSeguro, puertoDisponible, escribirEnv
} from './lib/configuracion.mjs'
import { loadEnv } from './lib/env.mjs'

loadEnv()

async function pedirPasswordPostgres() {
  if (esValorUtil(process.env.PGADMIN_PASSWORD)) return process.env.PGADMIN_PASSWORD.trim()
  if (!process.stdin.isTTY) {
    throw new Error('Define PGADMIN_URL o PGADMIN_PASSWORD para preparar la instalación sin terminal.')
  }
  const interfaz = createInterface({ input: process.stdin, output: process.stdout })
  try {
    const valor = await interfaz.question('Contraseña del rol postgres en esta máquina: ')
    if (!esValorUtil(valor)) throw new Error('La contraseña de postgres no puede estar vacía.')
    return valor.trim()
  } finally {
    interfaz.close()
  }
}

function prepararUrlAdmin() {
  if (esValorUtil(process.env.PGADMIN_URL)) return process.env.PGADMIN_URL.trim()
  return null
}

const dbYaConfigurado = esValorUtil(process.env.SIGAI_DB_PASSWORD)
const superadminYaConfigurado = esValorUtil(process.env.SUPERADMIN_PASSWORD)
const dbPassword = dbYaConfigurado ? process.env.SIGAI_DB_PASSWORD.trim() : passwordSeguro()
const superadminPassword = superadminYaConfigurado ? process.env.SUPERADMIN_PASSWORD.trim() : passwordSeguro()

const preferido = Number(process.env.SIGAI_PUERTO ?? process.env.NITRO_PORT ?? 3001)
const puerto = await puertoDisponible(preferido, '0.0.0.0')
const databaseUrl = `postgresql://sigai:${encodeURIComponent(dbPassword)}@127.0.0.1:5432/sigai`

const cambios = {
  DATABASE_URL: databaseUrl,
  SIGAI_DB_PASSWORD: dbPassword,
  SUPERADMIN_PASSWORD: superadminPassword,
  NITRO_HOST: '0.0.0.0',
  NITRO_PORT: String(puerto),
  SIGAI_PUERTO: String(puerto)
}

const urlAdmin = prepararUrlAdmin()
if (!urlAdmin) {
  const passwordAdmin = await pedirPasswordPostgres()
  cambios.PGADMIN_URL = `postgresql://postgres:${encodeURIComponent(passwordAdmin)}@127.0.0.1:5432/postgres`
}

escribirEnv(cambios)
for (const [clave, valor] of Object.entries(cambios)) process.env[clave] = String(valor)

console.log('[+] Configuración escrita en .env')
console.log('    Base de datos: postgresql://sigai:***@127.0.0.1:5432/sigai (sin depender de la red)')
console.log(`    Servidor: 0.0.0.0:${puerto}`)
console.log(`    Usuario inicial: superadmin / ${superadminYaConfigurado ? '(contraseña ya configurada)' : superadminPassword}`)
console.log(`    Equipo: ${nombreEquipo()}`)
for (const ip of direccionesRed()) console.log(`    URL informativa en red: http://${ip}:${puerto}`)
console.log('    Las direcciones de red sólo se muestran; no se guardan en la configuración.')

if (!cadenaConexionBase()) throw new Error('No se pudo resolver la cadena de conexión de la base.')
