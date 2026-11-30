import type { PoolClient } from 'pg'
import { fail } from './errores'
import type { EstadoPrestamo } from './esquemasPrestamos'

export interface FilaDevolucion {
  id: number
  folio: string
  prestamo_id: number
  estado: 'registrada' | 'cerrada'
  fecha: Date
  registrado_por: number
  fecha_cierre: Date | null
  motivo_cierre: string | null
  observaciones: string | null
}

export interface PendientePrestamo {
  detalles: number
  pendientes: number
  unidades: number
}

export async function devolucionBloqueada(client: PoolClient, id: number): Promise<FilaDevolucion> {
  const { rows } = await client.query<FilaDevolucion>(
    'SELECT * FROM devoluciones WHERE id = $1 FOR UPDATE',
    [id]
  )
  const fila = rows[0]
  if (!fila) fail(404, 'La devolución no existe.')
  return fila
}

export async function pendientesDePrestamo(client: PoolClient, prestamoId: number): Promise<PendientePrestamo> {
  const { rows } = await client.query<PendientePrestamo>(
    `SELECT count(*)::int AS detalles,
            COALESCE(sum(GREATEST(cantidad - cantidad_devuelta, 0)), 0)::int AS pendientes,
            COALESCE(sum(GREATEST(cantidad - cantidad_devuelta, 0)) FILTER (
              WHERE EXISTS (
                SELECT 1 FROM inventario i
                 WHERE i.id = prestamo_detalles.inventario_id AND i.tipo_control = 'unidad'
              )
            ), 0)::int AS unidades
       FROM prestamo_detalles
      WHERE prestamo_id = $1`,
    [prestamoId]
  )
  const fila = rows[0]
  if (!fila) fail(500, 'No se pudo consultar el pendiente del préstamo.')
  return {
    detalles: Number(fila.detalles),
    pendientes: Number(fila.pendientes),
    unidades: Number(fila.unidades ?? 0)
  }
}

/** Cambia el estado de las unidades aún activas a baja por resolución administrativa. */
export async function resolverUnidadesPrestamo(client: PoolClient, prestamoId: number): Promise<number> {
  const { rows } = await client.query<{ id: number; unidad_id: number }>(
    `SELECT pdu.id, pdu.unidad_id
       FROM prestamo_detalle_unidades pdu
       JOIN prestamo_detalles pd ON pd.id = pdu.detalle_id
      WHERE pd.prestamo_id = $1 AND pdu.estado = 'activo'
      FOR UPDATE OF pdu`,
    [prestamoId]
  )
  for (const fila of rows) {
    await client.query(
      "UPDATE inventario_unidades SET estado = 'baja' WHERE id = $1",
      [fila.unidad_id]
    )
    await client.query(
      "UPDATE prestamo_detalle_unidades SET estado = 'devuelto' WHERE id = $1",
      [fila.id]
    )
  }
  return rows.length
}

export function estadoTrasDevolucion(
  pendiente: number,
  huboIncidencia: boolean
): EstadoPrestamo {
  if (pendiente === 0) return 'devuelto'
  return huboIncidencia ? 'con_incidencia' : 'devuelto_parcialmente'
}
