import { spawn } from 'node:child_process'
import { createSocket } from 'node:dgram'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  cadenaConexionBase, direccionesRed, nombreEquipo, puertoDisponible, escribirEnv
} from './lib/configuracion.mjs'
import { loadEnv } from './lib/env.mjs'

loadEnv()

const servidor = resolve(process.cwd(), '.output/server/index.mjs')
if (!existsSync(servidor)) {
  throw new Error('No hay compilación. Ejecuta npm run build antes de npm run iniciar.')
}

const connectionString = cadenaConexionBase()
if (!connectionString) {
  throw new Error('Falta DATABASE_URL. Ejecuta npm run preparar:instalacion.')
}

const preferido = Number(process.env.SIGAI_PUERTO ?? process.env.NITRO_PORT ?? 3001)
const puerto = await puertoDisponible(preferido, '0.0.0.0')
if (String(puerto) !== String(process.env.NITRO_PORT ?? '')) {
  escribirEnv({ NITRO_PORT: String(puerto), SIGAI_PUERTO: String(puerto) })
}

const entorno = {
  ...process.env,
  DATABASE_URL: connectionString,
  NITRO_HOST: '0.0.0.0',
  NITRO_PORT: String(puerto)
}

console.log(`[+] SIGAI en http://127.0.0.1:${puerto}`)
console.log(`    Equipo: ${nombreEquipo()} · escuchando en todas las interfaces`)
console.log(`    URL por nombre (no cambia con la IP): http://${nombreEquipo()}:${puerto}`)
for (const ip of direccionesRed()) console.log(`    URL informativa en red: http://${ip}:${puerto}`)
console.log('    La IP de red no se guarda: los navegadores usan rutas relativas /api.')
console.log('    En otras máquinas usa SIGAI-Cliente.exe con la URL del maestro.')

// Permite que SIGAI-Cliente.exe encuentre este equipo sin escribir la IP.
const PUERTO_DESCUBRIR = 41234
try {
  const anuncio = createSocket({ type: 'udp4', reuseAddr: true })
  anuncio.on('error', () => {})
  anuncio.on('message', (mensaje, remoto) => {
    if (mensaje.toString('utf8').trim() !== 'SIGAI-DESCUBRIR') return
    const candidatas = [
      ...direccionesRed().map((ip) => `http://${ip}:${puerto}`),
      `http://${nombreEquipo()}:${puerto}`
    ]
    const respuesta = `SIGAI:${candidatas.join('|')}`
    anuncio.send(respuesta, remoto.port, remoto.address, () => {})
  })
  anuncio.bind(PUERTO_DESCUBRIR, '0.0.0.0')
  console.log(`    Descubrimiento automático activo en la red (UDP ${PUERTO_DESCUBRIR}).`)
} catch {
  console.log('    Aviso: no se pudo activar el descubrimiento automático; usa la URL manual.')
}

const proceso = spawn(process.execPath, [servidor], { stdio: 'inherit', env: entorno })
for (const senal of ['SIGINT', 'SIGTERM']) {
  process.on(senal, () => proceso.kill(senal))
}
proceso.on('exit', (codigo, senal) => {
  process.exit(codigo ?? (senal ? 1 : 0))
})
