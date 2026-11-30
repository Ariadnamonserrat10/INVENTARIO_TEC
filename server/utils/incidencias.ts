import type { PoolClient } from 'pg'
import { fail } from './errores'
import {
  puedeTransicionarIncidencia,
  type EstadoIncidencia
} from './esquemasIncidencias'
import type { Bodega } from './inventario'

export interface FilaIncidencia {
  id: number
  folio: string
  tipo: 'danado' | 'extraviado' | 'incompleto' | 'mantenimiento' | 'otro'
  estado: EstadoIncidencia
  gravedad: 'baja' | 'media' | 'alta'
  cantidad: number
  inventario_id: number
  unidad_id: number | null
  prestamo_id: number | null
  devolucion_id: number | null
  descripcion: string
  evidencia_url: string | null
  reportado_por: number
  atendido_por: number | null
  atendido_en: Date | null
}

const CAMPOS_PERMITIDOS = new Set(['atendido_por', 'atendido_en'])

export async function incidenciaBloqueada(client: PoolClient, id: number): Promise<FilaIncidencia> {
  const { rows } = await client.query<FilaIncidencia>(
    'SELECT * FROM incidencias WHERE id = $1 FOR UPDATE',
    [id]
  )
  const fila = rows[0]
  if (!fila) fail(404, 'La incidencia no existe.')
  return fila
}

export async function cambiarEstadoIncidencia(
  client: PoolClient,
  id: number,
  destino: EstadoIncidencia,
  campos: Record<string, unknown> = {}
): Promise<FilaIncidencia> {
  const anterior = await incidenciaBloqueada(client, id)
  if (!puedeTransicionarIncidencia(anterior.estado, destino)) {
    fail(400, `No se puede cambiar una incidencia de ${anterior.estado} a ${destino}.`)
  }
  for (const clave of Object.keys(campos)) {
    if (!CAMPOS_PERMITIDOS.has(clave)) fail(500, 'Campo de actualización no permitido.')
  }
  const columnas = Object.keys(campos)
  const valores = columnas.map((clave) => campos[clave])
  const sets = columnas.map((clave, i) => `${clave} = $${i + 1}`)
  const { rows } = await client.query<FilaIncidencia>(
    `UPDATE incidencias SET estado = $${sets.length + 1}${sets.length ? `, ${sets.join(', ')}` : ''}
      WHERE id = $${sets.length + 2} RETURNING *`,
    [...valores, destino, id]
  )
  const actual = rows[0]
  if (!actual) fail(500, 'No se pudo actualizar la incidencia.')
  return actual
}

/** Determina la bodega de origen conforme a la ubicación real del bien. */
export async function origenDeIncidencia(
  client: PoolClient,
  incidencia: FilaIncidencia,
  preferido?: Bodega | null
): Promise<Bodega> {
  if (preferido) return preferido
  if (incidencia.unidad_id) {
    const { rows } = await client.query<{ estado: string }>(
      'SELECT estado FROM inventario_unidades WHERE id = $1',
      [incidencia.unidad_id]
    )
    const estado = rows[0]?.estado
    if (estado === 'prestada') return 'cantidad_prestada'
    if (estado === 'apartada') return 'cantidad_apartada'
    if (estado === 'disponible') return 'cantidad_disponible'
    fail(400, 'La unidad indicada no está en una bodega que permita registrar la incidencia.')
  }
  if (incidencia.prestamo_id) {
    const { rows } = await client.query<{ estado: string }>(
      'SELECT estado FROM prestamos WHERE id = $1',
      [incidencia.prestamo_id]
    )
    if (['en_prestamo', 'vencido', 'devuelto_parcialmente', 'con_incidencia'].includes(rows[0]?.estado ?? '')) {
      return 'cantidad_prestada'
    }
  }
  return 'cantidad_disponible'
}
