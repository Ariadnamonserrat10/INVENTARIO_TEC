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
const salida = join(dist, `SIGAI-Instalador-${version}.exe`)
const fuente = join(raiz, 'scripts', 'instalador', 'Program.cs')

console.log(`[+] Paquete base: ${paquete}`)
console.log('[+] Compilando instalador .exe…')

const compilacion = spawnSync(
  csc,
  [
    '/nologo',
    '/target:exe',
    '/platform:anycpu',
    '/optimize+',
    '/codepage:65001',
    `/out:${salida}`,
    `/resource:${paquete},SIGAI.zip`,
    '/r:System.dll',
    '/r:System.Core.dll',
    fuente
  ],
  { stdio: 'inherit', env: process.env }
)

if (compilacion.error) throw compilacion.error
if (compilacion.status !== 0) throw new Error('No se pudo compilar el instalador.')

const bytes = statSync(salida).size
console.log(`\n[+] Instalador EXE generado: ${salida}`)
console.log(`    Tamaño: ${(bytes / 1024 / 1024).toFixed(1)} MB`)
console.log('    Doble clic para instalar. Incluye el paquete, Node y los scripts.')
