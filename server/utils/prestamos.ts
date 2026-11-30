import type { PoolClient } from 'pg'
import { fail } from './errores'
import { puedeTransicionarPrestamo, type EstadoPrestamo } from './esquemasPrestamos'

export interface FilaPrestamo {
  id: number
  folio: string
  apartado_id: number | null
  solicitante_id: number
  area_id: number
  estado: EstadoPrestamo
  fecha_solicitud: Date
  fecha_limite: Date
  creado_por: number
}

const CAMPOS_PERMITIDOS = new Set([
  'autorizado_por', 'fecha_autorizacion', 'entregado_por', 'fecha_entrega',
  'fecha_cierre', 'cancelado_por', 'cancelado_en', 'motivo_cancelacion'
])

export async function prestamoBloqueado(client: PoolClient, id: number): Promise<FilaPrestamo> {
  const { rows } = await client.query<FilaPrestamo>(
    'SELECT * FROM prestamos WHERE id = $1 FOR UPDATE',
    [id]
  )
  const fila = rows[0]
  if (!fila) fail(404, 'El préstamo no existe.')
  return fila
}

export async function cambiarEstadoPrestamo(
  client: PoolClient,
  id: number,
  destino: EstadoPrestamo,
  campos: Record<string, unknown> = {}
): Promise<{ anterior: FilaPrestamo; actual: FilaPrestamo }> {
  const anterior = await prestamoBloqueado(client, id)
  if (!puedeTransicionarPrestamo(anterior.estado, destino)) {
    fail(400, `No se puede cambiar un préstamo de ${anterior.estado} a ${destino}.`)
  }
  for (const clave of Object.keys(campos)) {
    if (!CAMPOS_PERMITIDOS.has(clave)) fail(500, 'Campo de actualización no permitido.')
  }
  const columnas = Object.keys(campos)
  const valores = columnas.map((clave) => campos[clave])
  const sets = columnas.map((clave, i) => `${clave} = $${i + 1}`)
  const { rows } = await client.query<FilaPrestamo>(
    `UPDATE prestamos SET estado = $${sets.length + 1}${sets.length ? `, ${sets.join(', ')}` : ''}
      WHERE id = $${sets.length + 2} RETURNING *`,
    [...valores, destino, id]
  )
  const actual = rows[0]
  if (!actual) fail(500, 'No se pudo actualizar el préstamo.')
  return { anterior, actual }
}

/** Bloquea unidades disponibles y las deja reservadas para el préstamo. */
export async function reservarUnidadesPrestamo(
  client: PoolClient,
  detalleId: number,
  inventarioId: number,
  cantidad: number
): Promise<number[]> {
  const tipo = await client.query<{ tipo_control: string }>(
    'SELECT tipo_control FROM inventario WHERE id = $1',
    [inventarioId]
  )
  if (tipo.rows[0]?.tipo_control !== 'unidad') return []

  const seleccion = await client.query<{ id: number }>(
    `SELECT id FROM inventario_unidades
      WHERE inventario_id = $1 AND estado = 'disponible'
      ORDER BY id
      LIMIT $2
      FOR UPDATE SKIP LOCKED`,
    [inventarioId, cantidad]
  )
  const ids = seleccion.rows.map((fila) => fila.id)
  if (ids.length < cantidad) {
    fail(400, 'No hay suficientes unidades individuales disponibles para el préstamo.')
  }
  for (const unidadId of ids) {
    await client.query(
      "UPDATE inventario_unidades SET estado = 'apartada' WHERE id = $1",
      [unidadId]
    )
    await client.query(
      `INSERT INTO prestamo_detalle_unidades (detalle_id, unidad_id, estado)
       VALUES ($1, $2, 'reservada')`,
      [detalleId, unidadId]
    )
  }
  return ids
}

/** Traslada la reserva de un apartado confirmado al préstamo, sin liberar la unidad. */
export async function vincularUnidadesDeApartado(
  client: PoolClient,
  detalleId: number,
  apartadoId: number
): Promise<number[]> {
  const { rows } = await client.query<{ unidad_id: number }>(
    `SELECT unidad_id FROM apartado_unidades
      WHERE apartado_id = $1 AND estado = 'activo'
      ORDER BY unidad_id
      FOR UPDATE`,
    [apartadoId]
  )
  for (const fila of rows) {
    await client.query(
      `INSERT INTO prestamo_detalle_unidades (detalle_id, unidad_id, estado)
       VALUES ($1, $2, 'reservada')`,
      [detalleId, fila.unidad_id]
    )
  }
  return rows.map((fila) => fila.unidad_id)
}

/** Las reservas de un apartado no se liberan: el apartado sigue reteniendo la unidad. */
export async function liberarReservasPrestamo(
  client: PoolClient,
  prestamoId: number,
  liberarUnidades: boolean
): Promise<number> {
  const { rows } = await client.query<{ id: number; unidad_id: number }>(
    `SELECT pdu.id, pdu.unidad_id
       FROM prestamo_detalle_unidades pdu
       JOIN prestamo_detalles pd ON pd.id = pdu.detalle_id
      WHERE pd.prestamo_id = $1 AND pdu.estado = 'reservada'
      FOR UPDATE OF pdu`,
    [prestamoId]
  )
  for (const fila of rows) {
    if (liberarUnidades) {
      await client.query(
        "UPDATE inventario_unidades SET estado = 'disponible' WHERE id = $1",
        [fila.unidad_id]
      )
    }
    await client.query(
      "UPDATE prestamo_detalle_unidades SET estado = 'liberado' WHERE id = $1",
      [fila.id]
    )
  }
  return rows.length
}

export async function entregarUnidadesPrestamo(client: PoolClient, prestamoId: number): Promise<number> {
  const { rows } = await client.query<{ id: number; unidad_id: number }>(
    `SELECT pdu.id, pdu.unidad_id
       FROM prestamo_detalle_unidades pdu
       JOIN prestamo_detalles pd ON pd.id = pdu.detalle_id
      WHERE pd.prestamo_id = $1 AND pdu.estado = 'reservada'
      FOR UPDATE OF pdu`,
    [prestamoId]
  )
  for (const fila of rows) {
    await client.query(
      "UPDATE inventario_unidades SET estado = 'prestada' WHERE id = $1",
      [fila.unidad_id]
    )
    await client.query(
      "UPDATE prestamo_detalle_unidades SET estado = 'activo', entregada = true WHERE id = $1",
      [fila.id]
    )
  }
  return rows.length
}

export interface TerminoActivo {
  id: number
  version: number
  contenido: string
}

export async function terminoActivo(client: PoolClient): Promise<TerminoActivo> {
  const { rows } = await client.query<TerminoActivo>(
    'SELECT id, version, contenido FROM terminos_condiciones WHERE activo'
  )
  const termino = rows[0]
  if (!termino) fail(400, 'No hay términos y condiciones activos.')
  return termino
}

export async function aceptacionRegistrada(client: PoolClient, prestamoId: number): Promise<boolean> {
  const { rows } = await client.query<{ id: number }>(
    'SELECT id FROM aceptaciones_terminos WHERE prestamo_id = $1 LIMIT 1',
    [prestamoId]
  )
  return Boolean(rows[0])
}
