import { useDb } from './db'

const CLAVES_PUBLICAS = [
  'nombre_institucion',
  'nombre_sistema',
  'nombre_departamento',
  'color_acento',
  'alerta_vencimiento_horas'
] as const

function convertir(valor: unknown): unknown {
  if (valor && typeof valor === 'object' && !Array.isArray(valor)) {
    return Object.fromEntries(
      Object.entries(valor as Record<string, unknown>).map(([clave, v]) => [clave, convertir(v)])
    )
  }
  return valor
}

export async function configuracionPublica(): Promise<Record<string, unknown>> {
  const { rows } = await useDb().query<{ clave: string; valor: unknown }>(
    `SELECT clave, valor FROM configuracion_institucion WHERE clave = ANY($1::text[])`,
    [[...CLAVES_PUBLICAS]]
  )
  const resultado: Record<string, unknown> = {}
  for (const fila of rows) resultado[fila.clave] = convertir(fila.valor)
  return resultado
}

export interface ConfiguracionSeguridad {
  horasSesion: number
  maxIntentos: number
  minutosBloqueo: number
}

function entero(valor: unknown, respaldo: number, min: number, max: number) {
  const numero = Number(valor)
  return Number.isInteger(numero) && numero >= min && numero <= max ? numero : respaldo
}

/** La configuración de seguridad se lee de BD en cada inicio de sesión. */
export async function configuracionSeguridad(): Promise<ConfiguracionSeguridad> {
  const { rows } = await useDb().query<{ clave: string; valor: unknown }>(
    `SELECT clave, valor FROM configuracion_institucion
      WHERE clave = ANY($1::text[])`,
    [['horas_sesion', 'intentos_login_maximos', 'minutos_bloqueo_login']]
  )
  const valores = new Map(rows.map((fila) => [fila.clave, fila.valor]))
  return {
    horasSesion: entero(valores.get('horas_sesion'), 8, 1, 24),
    maxIntentos: entero(valores.get('intentos_login_maximos'), 5, 3, 10),
    minutosBloqueo: entero(valores.get('minutos_bloqueo_login'), 15, 1, 1440)
  }
}
