import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { loadEnv } from './lib/env.mjs'

loadEnv()

const pasos = [
  ['Preparando configuración', 'scripts/preparar-instalacion.mjs', []],
  ['Creando rol y base de datos', 'scripts/setup-db.mjs', []],
  ['Aplicando migraciones', 'scripts/migrate.mjs', []],
  ['Cargando roles, permisos y superadmin', 'scripts/seed.mjs', []],
  ['Dejando la base limpia para entregar', 'scripts/limpiar-bd.mjs', ['--confirmar']]
]

const sinLimpieza = process.argv.includes('--sin-limpieza')
const lista = sinLimpieza ? pasos.filter(([_, archivo]) => !archivo.includes('limpiar-bd')) : pasos

for (const [etiqueta, archivo, argumentos] of lista) {
  console.log(`\n==> ${etiqueta}`)
  const resultado = spawnSync(process.execPath, [resolve(process.cwd(), archivo), ...argumentos], {
    stdio: 'inherit',
    env: process.env
  })
  if (resultado.error) throw resultado.error
  if (resultado.status !== 0) throw new Error(`Falló: ${archivo} (código ${resultado.status ?? 'desconocido'}).`)
}

console.log('\n[+] Instalación lista. Ejecuta npm run iniciar para levantar el servidor.')
