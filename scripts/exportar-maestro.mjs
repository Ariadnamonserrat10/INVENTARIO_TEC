import { spawnSync } from 'node:child_process'
import {
  cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync
} from 'node:fs'
import { basename, join } from 'node:path'

/**
 * Arma un kit para trasladar el sistema a la máquina que será el maestro:
 * instalador + respaldo binario más reciente + instrucciones.
 */
const raiz = process.cwd()
const dist = join(raiz, 'dist')
const version = JSON.parse(readFileSync(join(raiz, 'package.json'), 'utf8')).version ?? '0.0.0'
const fecha = new Date().toISOString().slice(0, 10)
const carpeta = join(dist, 'SIGAI-Maestro')
const zip = join(dist, `SIGAI-Maestro-${version}-${fecha}.zip`)

if (!existsSync(dist)) throw new Error('No existe dist. Ejecuta npm run empaquetar:exe primero.')

const instaladores = readdirSync(dist)
  .filter((nombre) => /^SIGAI-Instalador-.*\.exe$/i.test(nombre))
  .map((nombre) => join(dist, nombre))
  .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)
if (!instaladores.length) {
  throw new Error('No hay instalador .exe. Ejecuta npm run empaquetar:exe antes de exportar el maestro.')
}

const respaldos = join(raiz, 'respaldos')
const dumps = existsSync(respaldos)
  ? readdirSync(respaldos)
    .filter((nombre) => nombre.toLowerCase().endsWith('.dump'))
    .map((nombre) => join(respaldos, nombre))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)
  : []
if (!dumps.length) {
  throw new Error('No hay respaldos .dump. Ejecuta npm run exportar:bd antes de exportar el maestro.')
}

const instalador = instaladores[0]
const respaldo = dumps[0]

rmSync(carpeta, { recursive: true, force: true })
mkdirSync(join(carpeta, 'respaldo'), { recursive: true })

cpSync(instalador, join(carpeta, basename(instalador)))
cpSync(respaldo, join(carpeta, 'respaldo', basename(respaldo)))

writeFileSync(join(carpeta, 'LEEME-MAESTRO.txt'), `SIGAI - Traslado a la maquina maestra
=====================================

Este kit lleva el servidor y la base de datos a otro equipo.
La maquina donde estas ahora puede quedar como respaldo, pero solo una
debe estar encendida como maestra a la vez.

Contenido
---------
- ${basename(instalador)}
    Instalador completo: aplicacion, Node y scripts. No necesita Node aparte.
- respaldo\\${basename(respaldo)}
    Copia binaria de la base de datos actual.

Requisito en la maquina nueva
-----------------------------
PostgreSQL 14 o superior instalado y en ejecucion.
Ten a mano la contrasena del usuario "postgres" de ese equipo.

Pasos
-----
1. Copia esta carpeta completa a la maquina que sera la maestra.
2. Ejecuta ${basename(instalador)} y escribe INSTALAR.
   Se instalara en C:\\SIGAI si existe y hay permisos; si no, en
   %LOCALAPPDATA%\\SIGAI. Al terminar se abrira INSTALAR.cmd: escribe la
   contrasena de postgres y espera a que diga que la instalacion termino.
3. Copia respaldo\\${basename(respaldo)} a la carpeta respaldos\\ de la
   instalacion nueva, por ejemplo C:\\SIGAI\\respaldos\\.
4. En la instalacion nueva ejecuta RESTAURAR-BD.cmd y escribe RESTAURAR.
   Eso reemplaza la base vacia por los datos de este respaldo.
5. Ejecuta INICIAR.cmd. Anota la URL local y la URL por nombre del equipo.
6. En la maquina anterior, cierra su servidor (INICIAR.cmd). No dejes dos
   maestros encendidos: los clientes podrian escribir en bases distintas.

Acceso
------
Usuario: superadmin
Contrasena: Sigai.Admin.2026!
El sistema pedira cambiarla en el primer ingreso.

Clientes
--------
En las demas maquinas usa SIGAI-Cliente.exe. Busca el maestro en la red
local automaticamente; si cambia la IP, lo vuelve a buscar. Para acceso
desde fuera de la red, configura una URL de internet (tunel o DDNS).
`, 'utf8')

console.log('[+] Kit del maestro preparado.')
console.log(`    Carpeta:    ${carpeta}`)
console.log(`    Instalador: ${basename(instalador)}`)
console.log(`    Respaldo:   ${basename(respaldo)}`)

console.log('[+] Comprimiendo kit…')
const comprimir = spawnSync(
  'powershell',
  [
    '-NoProfile',
    '-NonInteractive',
    '-Command',
    `Compress-Archive -Path '${carpeta}\\*' -DestinationPath '${zip}' -CompressionLevel Optimal -Force`
  ],
  { stdio: 'inherit', env: process.env }
)
if (comprimir.error) throw comprimir.error
if (comprimir.status !== 0) throw new Error('No se pudo crear el ZIP del kit.')

console.log(`\n[+] Kit listo: ${zip}`)
console.log(`    Tamano: ${(statSync(zip).size / 1024 / 1024).toFixed(1)} MB`)
console.log('    Copia el ZIP a la maquina nueva y sigue LEEME-MAESTRO.txt.')
