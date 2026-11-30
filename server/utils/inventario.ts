import type { PoolClient } from 'pg'
import { fail } from './errores'

type ClaveCantidad =
  | 'cantidad_total'
  | 'cantidad_disponible'
  | 'cantidad_apartada'
  | 'cantidad_prestada'
  | 'cantidad_danada'
  | 'cantidad_extraviada'
  | 'cantidad_mantenimiento'
  | 'cantidad_baja'

const CLAVES: ClaveCantidad[] = [
  'cantidad_total',
  'cantidad_disponible',
  'cantidad_apartada',
  'cantidad_prestada',
  'cantidad_danada',
  'cantidad_extraviada',
  'cantidad_mantenimiento',
  'cantidad_baja'
]

export type TipoMovimiento =
  | 'entrada' | 'salida' | 'ajuste' | 'apartado' | 'liberacion_apartado'
  | 'prestamo' | 'devolucion' | 'dano' | 'extravio' | 'recuperacion'
  | 'baja' | 'transferencia' | 'reparacion' | 'reposicion'

export type Bodega = Exclude<ClaveCantidad, 'cantidad_total'>

export interface FilaInventario {
  id: number
  codigo_inventario: string
  nombre_articulo: string
  area_id: number
  estado: string
  eliminado_en: Date | null
  cantidad_total: number
  cantidad_disponible: number
  cantidad_apartada: number
  cantidad_prestada: number
  cantidad_danada: number
  cantidad_extraviada: number
  cantidad_mantenimiento: number
  cantidad_baja: number
}

export interface AplicarMovimientoEntrada {
  inventarioId: number
  tipo: TipoMovimiento
  cantidad: number
  usuarioId: number
  motivo: string
  observaciones?: string | null
  areaOrigenId?: number | null
  areaDestinoId?: number | null
  unidadId?: number | null
  referenciaTipo?: string | null
  referenciaId?: string | null
  delta?: number
  desdeApartado?: boolean
  origen?: Bodega
  destino?: Bodega
}

export async function siguienteFolio(client: PoolClient, prefijo: string): Promise<string> {
  const { rows } = await client.query<{ folio: string }>(
    'SELECT sigai_siguiente_folio($1) AS folio',
    [prefijo]
  )
  const fila = rows[0]
  if (!fila) fail(500, 'No se pudo generar el folio.')
  return fila.folio
}

export async function inventarioBloqueado(
  client: PoolClient,
  id: number,
  permitirBaja = false
): Promise<FilaInventario> {
  const { rows } = await client.query<FilaInventario>(
    'SELECT * FROM inventario WHERE id = $1 FOR UPDATE',
    [id]
  )
  const fila = rows[0]
  if (!fila || fila.eliminado_en) fail(404, 'El artículo no existe o fue eliminado.')
  if (fila.estado === 'baja' && !permitirBaja) {
    fail(400, 'El artículo dado de baja no admite nuevas operaciones.')
  }
  return fila
}

function cambiosPorTipo(entrada: AplicarMovimientoEntrada): Partial<Record<ClaveCantidad, number>> {
  const { cantidad: c, tipo, delta, desdeApartado, origen, destino } = entrada
  switch (tipo) {
    case 'entrada':
    case 'reposicion':
      return { cantidad_total: c, cantidad_disponible: c }
    case 'salida':
      return { cantidad_total: -c, cantidad_disponible: -c }
    case 'ajuste':
      return { cantidad_total: delta ?? 0, cantidad_disponible: delta ?? 0 }
    case 'apartado':
      return { cantidad_apartada: c, cantidad_disponible: -c }
    case 'liberacion_apartado':
      return { cantidad_apartada: -c, cantidad_disponible: c }
    case 'prestamo':
      return desdeApartado
        ? { cantidad_prestada: c, cantidad_apartada: -c }
        : { cantidad_prestada: c, cantidad_disponible: -c }
    case 'devolucion':
      return { cantidad_prestada: -c, [destino ?? 'cantidad_disponible']: c }
    case 'dano':
      return { [origen ?? 'cantidad_prestada']: -c, [destino ?? 'cantidad_danada']: c }
    case 'extravio':
      return { [origen ?? 'cantidad_prestada']: -c, [destino ?? 'cantidad_extraviada']: c }
    case 'recuperacion':
      return { [origen ?? 'cantidad_extraviada']: -c, cantidad_disponible: c }
    case 'baja':
      return { [origen ?? 'cantidad_disponible']: -c, cantidad_baja: c }
    case 'reparacion':
      return { cantidad_mantenimiento: -c, cantidad_disponible: c }
    case 'transferencia':
      return {}
  }
}

/**
 * Aplica un movimiento y actualiza existencias en la MISMA transacción.
 * Ninguna operación de inventario puede saltarse esta función.
 */
export async function aplicarMovimiento(
  client: PoolClient,
  entrada: AplicarMovimientoEntrada
): Promise<{ folio: string; cantidades: Record<ClaveCantidad, number> }> {
  const operacionesDeLiberacion = entrada.tipo === 'liberacion_apartado'
    || entrada.tipo === 'devolucion'
    || entrada.tipo === 'recuperacion'
  const actual = await inventarioBloqueado(client, entrada.inventarioId, operacionesDeLiberacion)
  const cambios = cambiosPorTipo(entrada)

  const nuevas = { ...actual } as Record<ClaveCantidad, number>
  for (const clave of CLAVES) nuevas[clave] = actual[clave]

  for (const [clave, valor] of Object.entries(cambios) as [ClaveCantidad, number][]) {
    nuevas[clave] = nuevas[clave] + valor
    if (nuevas[clave] < 0) {
      fail(400, `No hay unidades suficientes para ${clave.replace('cantidad_', '')}.`)
    }
  }

  if (nuevas.cantidad_disponible !==
      nuevas.cantidad_total - nuevas.cantidad_apartada - nuevas.cantidad_prestada
      - nuevas.cantidad_danada - nuevas.cantidad_extraviada
      - nuevas.cantidad_mantenimiento - nuevas.cantidad_baja) {
    fail(400, 'La operación dejaría existencias incoherentes.')
  }

  const parametros = CLAVES.map((clave) => nuevas[clave])
  await client.query(
    `UPDATE inventario
        SET ${CLAVES.map((clave, i) => `${clave} = $${i + 1}`).join(', ')},
            estado = CASE
              WHEN cantidad_baja >= cantidad_total AND cantidad_total > 0 THEN 'baja'
              ELSE estado
            END
      WHERE id = $${CLAVES.length + 1}`,
    [...parametros, entrada.inventarioId]
  )

  const folio = await siguienteFolio(client, 'MOV')
  await client.query(
    `INSERT INTO movimientos_inventario
      (folio, inventario_id, unidad_id, tipo_movimiento, cantidad, usuario_id,
       area_origen_id, area_destino_id, motivo, observaciones, referencia_tipo, referencia_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
    [
      folio,
      entrada.inventarioId,
      entrada.unidadId ?? null,
      entrada.tipo,
      Math.abs(entrada.tipo === 'ajuste' ? entrada.delta ?? 0 : entrada.cantidad),
      entrada.usuarioId,
      entrada.areaOrigenId ?? null,
      entrada.areaDestinoId ?? null,
      entrada.motivo,
      entrada.observaciones ?? null,
      entrada.referenciaTipo ?? null,
      entrada.referenciaId ?? null
    ]
  )

  if (entrada.tipo === 'transferencia' && entrada.areaDestinoId) {
    await client.query('UPDATE inventario SET area_id = $2 WHERE id = $1', [entrada.inventarioId, entrada.areaDestinoId])
  }

  return { folio, cantidades: nuevas }
}
