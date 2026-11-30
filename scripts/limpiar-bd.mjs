import { createInterface } from 'node:readline/promises'
import pg from 'pg'
import { cadenaConexionBase } from './lib/configuracion.mjs'
import { loadEnv } from './lib/env.mjs'

loadEnv()

/**
 * Limpieza para empaquetado: se conservan roles, permisos, configuración,
 * términos vigentes y el usuario superadmin. Todo lo demás se elimina.
 * No se puede ejecutar por accidente: pide confirmación escribiendo LIMPIAR.
 */
const OPERACIONALES = [
  'incidencia_resoluciones',
  'incidencias',
  'devolucion_unidades',
  'devolucion_detalles',
  'devoluciones',
  'aceptaciones_terminos',
  'prestamo_detalle_unidades',
  'prestamo_detalles',
  'prestamos',
  'apartado_unidades',
  'apartados',
  'solicitantes',
  'movimientos_inventario',
  'inventario_unidades',
  'inventario',
  'folios',
  'sesiones',
  'auditoria',
  'proveedores',
  'ubicaciones',
  'areas',
  'categorias',
  'unidades_medida'
]

async function confirmar() {
  if (process.argv.includes('--confirmar')) return
  if (!process.stdin.isTTY) {
    throw new Error('Sin terminal interactiva usa --confirmar para limpiar la base.')
  }
  const interfaz = createInterface({ input: process.stdin, output: process.stdout })
  try {
    const respuesta = await interfaz.question(
      'Esto borrará inventario, movimientos, préstamos, apartados, incidencias, catálogos y auditoría. Escribe LIMPIAR para continuar: '
    )
    if (respuesta.trim().toUpperCase() !== 'LIMPIAR') throw new Error('Limpieza cancelada.')
  } finally {
    interfaz.close()
  }
}

const connectionString = cadenaConexionBase()
if (!connectionString) {
  throw new Error('Falta configurar la base. Ejecuta npm run preparar:instalacion primero.')
}

await confirmar()

const client = new pg.Client({ connectionString })
try {
  await client.connect()
  await client.query('BEGIN')
  await client.query(`TRUNCATE TABLE ${OPERACIONALES.join(', ')} RESTART IDENTITY`)
  await client.query("DELETE FROM usuarios WHERE lower(nombre_usuario) <> 'superadmin'")
  await client.query(`UPDATE usuarios
     SET activo = true, debe_cambiar_password = true, tutorial_visto = false,
         intentos_fallidos = 0, bloqueado_hasta = NULL
   WHERE lower(nombre_usuario) = 'superadmin'`)
  await client.query('COMMIT')
  console.log('[+] Base limpia: se conservaron roles, permisos, configuración, términos y superadmin.')
} catch (error) {
  await client.query('ROLLBACK').catch(() => {})
  throw error
} finally {
  await client.end()
}
