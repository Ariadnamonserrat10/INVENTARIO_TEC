import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// node --env-file=.env es preferido; este loader cubre ejecuciones directas.
export function loadEnv() {
  try {
    const contenido = readFileSync(resolve(process.cwd(), '.env'), 'utf8')
    for (const linea of contenido.split(/\r?\n/)) {
      const limpia = linea.trim()
      if (!limpia || limpia.startsWith('#')) continue
      const indice = limpia.indexOf('=')
      if (indice < 0) continue
      const clave = limpia.slice(0, indice).trim()
      let valor = limpia.slice(indice + 1).trim()
      if ((valor.startsWith('"') && valor.endsWith('"')) || (valor.startsWith("'") && valor.endsWith("'"))) {
        valor = valor.slice(1, -1)
      }
      if (!(clave in process.env)) process.env[clave] = valor
    }
  } catch {
    // Sin .env: se confía en variables del entorno o --env-file.
  }
}

export function required(name) {
  const valor = process.env[name]
  if (!valor || valor.includes('CAMBIAR')) {
    throw new Error(`La variable ${name} no está configurada o aún tiene el valor de ejemplo.`)
  }
  return valor
}
