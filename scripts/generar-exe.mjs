import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const raiz = process.cwd()
const dist = join(raiz, 'dist')
const csc = 'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe'

if (!existsSync(csc)) {
  throw new Error('No se encontró el compilador de .NET Framework (csc.exe).')
}

function zips() {
  if (!existsSync(dist)) return []
  return readdirSync(dist)
    .filter((nombre) => /^SIGAI-\d.*\.zip$/.test(nombre))
    .map((nombre) => join(dist, nombre))
}

let paquetes = zips()
if (!paquetes.length) {
  console.log('[+] No hay ZIP. Ejecutando el empaquetado…')
  const resultado = spawnSync(process.execPath, [join(raiz, 'scripts', 'empaquetar.mjs')], {
    stdio: 'inherit',
    env: process.env
  })
  if (resultado.status !== 0) throw new Error('Falló npm run empaquetar.')
  paquetes = zips()
}

const paquete = paquetes
  .map((ruta) => ({ ruta, fecha: statSync(ruta).mtimeMs }))
  .sort((a, b) => b.fecha - a.fecha)[0].ruta

const version = JSON.parse(readFileSync(join(raiz, 'package.json'), 'utf8')).version ?? '0.0.0'

function compilar(fuente, salida, recursos = []) {
  const argumentos = [
    '/nologo',
    '/target:exe',
    '/platform:anycpu',
    '/optimize+',
    '/codepage:65001',
    `/out:${salida}`,
    ...recursos,
    '/r:System.dll',
    '/r:System.Core.dll',
    fuente
  ]
  const resultado = spawnSync(csc, argumentos, { stdio: 'inherit', env: process.env })
  if (resultado.error) throw resultado.error
  if (resultado.status !== 0) throw new Error(`No se pudo compilar ${fuente}.`)
  return statSync(salida).size
}

const instalador = join(dist, `SIGAI-Instalador-${version}.exe`)
console.log(`[+] Paquete base: ${paquete}`)
console.log('[+] Compilando instalador maestro .exe…')
const bytesInstalador = compilar(
  join(raiz, 'scripts', 'instalador', 'Program.cs'),
  instalador,
  [`/resource:${paquete},SIGAI.zip`]
)

const cliente = join(dist, `SIGAI-Cliente-${version}.exe`)
console.log('[+] Compilando cliente .exe…')
const bytesCliente = compilar(
  join(raiz, 'scripts', 'cliente', 'Program.cs'),
  cliente
)

console.log(`\n[+] Instalador maestro: ${instalador}`)
console.log(`    ${(bytesInstalador / 1024 / 1024).toFixed(1)} MB · incluye base de datos y servidor`)
console.log(`[+] Cliente de red:     ${cliente}`)
console.log(`    ${(bytesCliente / 1024).toFixed(0)} KB · se conecta al servidor maestro`)
console.log('    Instala el maestro en una sola máquina; en las demás usa el cliente.')
