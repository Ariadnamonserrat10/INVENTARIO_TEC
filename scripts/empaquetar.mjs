import { spawnSync } from 'node:child_process'
import {
  cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync
} from 'node:fs'
import { basename, join, resolve } from 'node:path'

const raiz = process.cwd()
const salida = join(raiz, '.output', 'server', 'index.mjs')
if (!existsSync(salida)) {
  throw new Error('No hay compilación. Ejecuta npm run build antes de npm run empaquetar.')
}

const version = JSON.parse(readFileSync(join(raiz, 'package.json'), 'utf8')).version ?? '0.0.0'
const marca = new Date().toISOString().slice(0, 10)
const destino = join(raiz, 'dist', 'SIGAI')
const zip = join(raiz, 'dist', `SIGAI-${version}-${marca}.zip`)

if (existsSync(join(raiz, 'dist'))) rmSync(join(raiz, 'dist'), { recursive: true, force: true })
mkdirSync(destino, { recursive: true })

function copiar(origen, relativo) {
  const objetivo = join(destino, relativo)
  if (!existsSync(origen)) throw new Error(`Falta ${origen}`)
  mkdirSync(join(objetivo, '..'), { recursive: true })
  cpSync(origen, objetivo, { recursive: true })
}

function tamano(ruta) {
  if (!existsSync(ruta)) return 0
  const info = statSync(ruta)
  if (!info.isDirectory()) return info.size
  return readdirSync(ruta).reduce((total, hijo) => total + tamano(join(ruta, hijo)), 0)
}

console.log('[+] Copiando aplicación compilada…')
copiar(join(raiz, '.output'), '.output')

console.log('[+] Copiando migraciones…')
copiar(join(raiz, 'server', 'db', 'migrations'), join('server', 'db', 'migrations'))

console.log('[+] Copiando configuración ya generada…')
const envOriginal = readFileSync(join(raiz, '.env'), 'utf8')
const envPortable = envOriginal
  .split(/\r?\n/)
  // La contraseña del rol postgres pertenece al equipo actual; en otro equipo
  // el instalador la pide y reescribe esta línea.
  .filter((linea) => !/^\s*PGADMIN_URL\s*=/i.test(linea))
  .join('\n')
  .replace(/\n+$/, '')
writeFileSync(join(destino, '.env'), `${envPortable}\n`, 'utf8')
cpSync(join(raiz, '.env.example'), join(destino, '.env.example'))
cpSync(join(raiz, 'package.json'), join(destino, 'package.json'))

console.log('[+] Incluyendo Node portátil…')
const nodeExe = process.env.SIGAI_NODE_EXE || process.execPath
if (process.platform === 'win32' && !/node\.exe$/i.test(basename(nodeExe))) {
  throw new Error('No se encontró node.exe para empaquetar. Define SIGAI_NODE_EXE con la ruta completa.')
}
mkdirSync(join(destino, 'node'), { recursive: true })
cpSync(nodeExe, join(destino, 'node', basename(nodeExe)))

console.log('[+] Empaquetando scripts de instalación y respaldo…')
const entradas = [
  'iniciar.mjs',
  'instalar.mjs',
  'preparar-instalacion.mjs',
  'setup-db.mjs',
  'migrate.mjs',
  'seed.mjs',
  'limpiar-bd.mjs',
  'exportar-bd.mjs',
  'restaurar-bd.mjs',
  'cambiar-superadmin.mjs'
]
const esbuild = join(raiz, 'node_modules', 'esbuild', 'bin', 'esbuild')
if (!existsSync(esbuild)) throw new Error('Falta esbuild. Ejecuta npm install antes de empaquetar.')

mkdirSync(join(destino, 'scripts'), { recursive: true })
for (const entrada of entradas) {
  const resultado = spawnSync(
    process.execPath,
    [
      esbuild,
      join(raiz, 'scripts', entrada),
      '--bundle',
      '--platform=node',
      '--format=esm',
      '--target=node22',
      '--external:pg-native',
      '--banner:js=import { createRequire } from "node:module"; const require = createRequire(import.meta.url);',
      `--outfile=${join(destino, 'scripts', entrada)}`,
      '--log-level=warning'
    ],
    { stdio: 'inherit', env: process.env }
  )
  if (resultado.error) throw resultado.error
  if (resultado.status !== 0) throw new Error(`No se pudo empaquetar scripts/${entrada}.`)
}

function escribirCmd(nombre, contenido) {
  writeFileSync(join(destino, nombre), `${contenido.replace(/\r?\n/g, '\r\n')}\r\n`, 'utf8')
}

escribirCmd('INSTALAR.cmd', `@echo off
title SIGAI - Instalacion
cd /d "%~dp0"
echo.
echo  SIGAI - Instalacion en este equipo
echo  -----------------------------------
echo  Se creara la base sigai, se aplicaran las migraciones y la base
echo  quedara limpia para entregar (sin inventario, prestamos ni auditoria).
echo  Conserva roles, permisos, configuracion, terminos y superadmin.
echo.
set /p CONFIRMA=Escribe INSTALAR para continuar: 
if /I not "%CONFIRMA%"=="INSTALAR" (
  echo Instalacion cancelada.
  pause
  exit /b 1
)
echo.
node\\node.exe scripts\\instalar.mjs
set CODIGO=%ERRORLEVEL%
echo.
if "%CODIGO%"=="0" (
  echo Listo. Ejecuta INICIAR.cmd para abrir el sistema.
) else (
  echo La instalacion termino con errores. Revisa el mensaje anterior.
)
pause
exit /b %CODIGO%
`)

escribirCmd('INICIAR.cmd', `@echo off
title SIGAI - Servidor
cd /d "%~dp0"
node\\node.exe scripts\\iniciar.mjs
if errorlevel 1 pause
`)

escribirCmd('EXPORTAR-BD.cmd', `@echo off
title SIGAI - Exportar base de datos
cd /d "%~dp0"
node\\node.exe scripts\\exportar-bd.mjs
echo.
pause
`)

escribirCmd('LIMPIAR-BD.cmd', `@echo off
title SIGAI - Limpiar base de datos
cd /d "%~dp0"
echo.
echo  Esta accion borra inventario, movimientos, prestamos, apartados,
echo  incidencias, catalogos y auditoria. No se puede deshacer.
echo  Se conservan roles, permisos, configuracion, terminos y superadmin.
echo.
node\\node.exe scripts\\limpiar-bd.mjs
echo.
pause
`)

escribirCmd('CAMBIAR-CLAVE.cmd', `@echo off
title SIGAI - Cambiar contrasena de superadmin
cd /d "%~dp0"
echo.
echo  Escribe la nueva contrasena de superadmin (minimo 10 caracteres).
echo  Se guardara en la base y en .env.
echo.
set /p CLAVE=Nueva contrasena: 
node\\node.exe scripts\\cambiar-superadmin.mjs "%CLAVE%"
echo.
pause
`)

escribirCmd('RESTAURAR-BD.cmd', `@echo off
title SIGAI - Restaurar base de datos
cd /d "%~dp0"
echo.
echo  Reemplaza la base actual por un respaldo .dump.
echo  Usa el respaldo mas reciente de la carpeta respaldos\\.
echo  Los datos actuales de esta maquina se perderan.
echo.
node\\node.exe scripts\\restaurar-bd.mjs
echo.
pause
`)

writeFileSync(join(destino, 'LEEME.txt'), `SIGAI - Paquete listo para instalar
====================================

Contenido
---------
- .output/            Aplicacion ya compilada.
- node/node.exe       Runtime incluido; no hace falta instalar Node.
- scripts/            Instalacion, arranque, limpieza y respaldo.
- .env                Configuracion ya generada para este paquete.

Requisito
---------
PostgreSQL 14 o superior instalado y en ejecucion en el equipo.
El instalador pedira la contrasena del usuario "postgres" de ese equipo.

Instalar
--------
1. Descomprime toda la carpeta en una ruta fija, por ejemplo C:\\SIGAI.
2. Ejecuta INSTALAR.cmd y escribe INSTALAR para confirmar.
3. Ejecuta INICIAR.cmd. La consola mostrara la URL local y las URLs de red.

Acceso inicial
--------------
Usuario: superadmin
Contrasena: la definida en SUPERADMIN_PASSWORD dentro de .env
El sistema pedira cambiarla en el primer ingreso.
Para definirla sin entrar al sistema, ejecuta CAMBIAR-CLAVE.cmd.

Red e IP
--------
El servidor escucha en todas las interfaces y el navegador usa rutas
relativas /api. Si cambia la IP del equipo, la base sigue conectada por
127.0.0.1 y solo debes abrir la nueva URL que muestra INICIAR.cmd.
No edites .env con la IP de la red.

Varias maquinas
---------------
En este equipo (maestro) instala con SIGAI-Instalador.exe.
En las demas maquinas usa SIGAI-Cliente.exe: busca el maestro en la red
local automaticamente y guarda la direccion. Si cambia la IP, la vuelve
a buscar; si hay internet configurado, usa esa direccion de respaldo.

Exportar la base
----------------
Ejecuta EXPORTAR-BD.cmd. Los archivos se guardan en respaldos\\:
- sigai-FECHA.dump  copia binaria para pg_restore
- sigai-FECHA.sql   volcado legible para psql

Restaurar o cambiar de maestro
------------------------------
Copia el .dump a la carpeta respaldos\\ de la instalacion nueva y ejecuta
RESTAURAR-BD.cmd. Escribe RESTAURAR para confirmar. Reemplaza la base
actual por el respaldo y cierra las conexiones abiertas.
Usa este procedimiento al mover el sistema a otra maquina maestra.

Limpiar la base
---------------
Ejecuta LIMPIAR-BD.cmd y confirma escribiendo LIMPIAR. La accion es
irreversible y deja la base lista para una nueva entrega.
`, 'utf8')

const bytes = tamano(destino)
console.log(`[+] Carpeta lista: ${destino} (${(bytes / 1024 / 1024).toFixed(1)} MB)`)

console.log('[+] Comprimiendo paquete…')
const comprimir = spawnSync(
  'powershell',
  [
    '-NoProfile',
    '-NonInteractive',
    '-Command',
    `Compress-Archive -Path '${destino}\\*' -DestinationPath '${zip}' -CompressionLevel Optimal -Force`
  ],
  { stdio: 'inherit', env: process.env }
)
if (comprimir.error) throw comprimir.error
if (comprimir.status !== 0) throw new Error('No se pudo crear el archivo ZIP.')

console.log(`\n[+] Instalador generado: ${zip}`)
console.log(`    Tamano del ZIP: ${(statSync(zip).size / 1024 / 1024).toFixed(1)} MB`)
console.log('    Prueba: descomprime en otra carpeta y ejecuta INSTALAR.cmd.')
