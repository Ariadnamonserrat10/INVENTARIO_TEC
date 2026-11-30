import { spawn } from 'node:child_process'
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
for (const ip of direccionesRed()) console.log(`    URL informativa en red: http://${ip}:${puerto}`)
console.log('    La IP de red no se guarda: los navegadores usan rutas relativas /api.')

const proceso = spawn(process.execPath, [servidor], { stdio: 'inherit', env: entorno })
for (const senal of ['SIGINT', 'SIGTERM']) {
  process.on(senal, () => proceso.kill(senal))
}
proceso.on('exit', (codigo, senal) => {
  process.exit(codigo ?? (senal ? 1 : 0))
})
