import type { PoolClient } from 'pg'
import { fail } from './errores'
import { puedeTransicionar, type EstadoApartado } from './esquemasApartados'

export interface SolicitanteDatos {
  tipo: 'estudiante' | 'personal' | 'externo'
  nombre: string
  apellidos?: string | null
  telefono?: string | null
  correo?: string | null
  numero_control?: string | null
  carrera?: string | null
  semestre?: number | null
  area_id?: number | null
}

export interface FilaApartado {
  id: number
  folio: string
  inventario_id: number
  cantidad: number
  solicitante_id: number
  area_id: number
  estado: EstadoApartado
  fecha_limite: Date
  creado_por: number
}

export async function obtenerOCrearSolicitante(
  client: PoolClient,
  datos: SolicitanteDatos | null,
  solicitanteId?: number | null
): Promise<number> {
  if (solicitanteId) {
    const { rows } = await client.query<{ id: number }>(
      'SELECT id FROM solicitantes WHERE id = $1 AND activo AND eliminado_en IS NULL',
      [solicitanteId]
    )
    const existente = rows[0]
    if (!existente) fail(400, 'El solicitante indicado no existe o está desactivado.')
    return existente.id
  }
  if (!datos) fail(400, 'Debes indicar un solicitante.')

  const esEstudiante = datos.tipo === 'estudiante'
  const numeroControl = esEstudiante ? datos.numero_control?.trim().toUpperCase() ?? null : null
  const carrera = esEstudiante ? datos.carrera?.trim() ?? null : null
  const correo = datos.correo?.trim().toLowerCase() ?? null

  if (numeroControl) {
    const { rows } = await client.query<{ id: number }>(
      `SELECT id FROM solicitantes
        WHERE tipo = 'estudiante' AND lower(numero_control) = lower($1) AND eliminado_en IS NULL`,
      [numeroControl]
    )
    if (rows[0]) return rows[0].id
  }
  if (correo) {
    const { rows } = await client.query<{ id: number }>(
      'SELECT id FROM solicitantes WHERE lower(correo) = lower($1) AND eliminado_en IS NULL',
      [correo]
    )
    if (rows[0]) return rows[0].id
  }

  const { rows } = await client.query<{ id: number }>(
    `INSERT INTO solicitantes
      (tipo, nombre, apellidos, telefono, correo, numero_control, carrera, semestre, area_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     RETURNING id`,
    [
      datos.tipo,
      datos.nombre.trim(),
      datos.apellidos ?? null,
      datos.telefono ?? null,
      correo,
      numeroControl,
      carrera,
      datos.semestre ?? null,
      datos.area_id ?? null
    ]
  )
  const creado = rows[0]
  if (!creado) fail(500, 'No se pudo registrar el solicitante.')
  return creado.id
}

/** Reserva unidades individuales disponibles con bloqueo pesimista. */
export async function reservarUnidades(
  client: PoolClient,
  inventarioId: number,
  cantidad: number,
  apartadoId: number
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
    fail(400, 'No hay suficientes unidades individuales disponibles para apartar.')
  }
  for (const unidadId of ids) {
    await client.query('UPDATE inventario_unidades SET estado = $2 WHERE id = $1', [unidadId, 'apartada'])
    await client.query(
      'INSERT INTO apartado_unidades (apartado_id, unidad_id) VALUES ($1, $2)',
      [apartadoId, unidadId]
    )
  }
  return ids
}

export async function liberarUnidades(client: PoolClient, apartadoId: number): Promise<void> {
  const { rows } = await client.query<{ unidad_id: number }>(
    `SELECT unidad_id FROM apartado_unidades WHERE apartado_id = $1 AND estado = 'activo' FOR UPDATE`,
    [apartadoId]
  )
  for (const fila of rows) {
    await client.query('UPDATE inventario_unidades SET estado = $2 WHERE id = $1', [fila.unidad_id, 'disponible'])
    await client.query(
      `UPDATE apartado_unidades SET estado = 'liberado' WHERE apartado_id = $1 AND unidad_id = $2`,
      [apartadoId, fila.unidad_id]
    )
  }
}

/** Transferencia de unidades apartadas a préstamo; la usa la Etapa 4. */
export async function entregarUnidades(client: PoolClient, apartadoId: number): Promise<void> {
  const { rows } = await client.query<{ unidad_id: number }>(
    `SELECT unidad_id FROM apartado_unidades WHERE apartado_id = $1 AND estado = 'activo' FOR UPDATE`,
    [apartadoId]
  )
  for (const fila of rows) {
    await client.query('UPDATE inventario_unidades SET estado = $2 WHERE id = $1', [fila.unidad_id, 'prestada'])
    await client.query(
      `UPDATE apartado_unidades SET estado = 'entregado' WHERE apartado_id = $1 AND unidad_id = $2`,
      [apartadoId, fila.unidad_id]
    )
  }
}

export async function apartadoBloqueado(client: PoolClient, id: number): Promise<FilaApartado> {
  const { rows } = await client.query<FilaApartado>(
    'SELECT * FROM apartados WHERE id = $1 FOR UPDATE',
    [id]
  )
  const fila = rows[0]
  if (!fila) fail(404, 'El apartado no existe.')
  return fila
}

export async function cambiarEstadoApartado(
  client: PoolClient,
  id: number,
  destino: EstadoApartado,
  campos: Record<string, unknown> = {}
): Promise<{ anterior: FilaApartado; actual: FilaApartado }> {
  const anterior = await apartadoBloqueado(client, id)
  if (!puedeTransicionar(anterior.estado, destino)) {
    fail(400, `No se puede cambiar un apartado de ${anterior.estado} a ${destino}.`)
  }
  const columnas = Object.keys(campos)
  const valores = columnas.map((clave) => campos[clave])
  const sets = columnas.map((clave, i) => `${clave} = $${i + 1}`)
  const { rows } = await client.query<FilaApartado>(
    `UPDATE apartados SET estado = $${sets.length + 1}${sets.length ? `, ${sets.join(', ')}` : ''}
      WHERE id = $${sets.length + 2} RETURNING *`,
    [...valores, destino, id]
  )
  const actual = rows[0]
  if (!actual) fail(500, 'No se pudo actualizar el apartado.')
  return { anterior, actual }
}

export function fechaLimiteDe(fecha: string): Date {
  return new Date(`${fecha}T23:59:59Z`)
}
