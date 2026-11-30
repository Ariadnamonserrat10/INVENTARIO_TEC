import { requirePermission } from '../../utils/auth'
import { useDb } from '../../utils/db'
import { parsear, esquemaFiltrosApartados } from '../../utils/validacion'
import { traducirErrorDb } from '../../utils/errores'

const ORDENES: Record<string, string> = {
  folio: 'a.folio',
  fecha: 'a.fecha_solicitud',
  limite: 'a.fecha_limite',
  estado: 'a.estado'
}

export default defineEventHandler(async (event) => {
  await requirePermission(event, 'apartados.ver')
  const filtros = parsear(esquemaFiltrosApartados, getQuery(event))
  const condiciones = ['1 = 1']
  const parametros: unknown[] = []

  if (filtros.q) {
    parametros.push(`%${filtros.q}%`)
    const p = `$${parametros.length}`
    condiciones.push(`(a.folio ILIKE ${p} OR i.nombre_articulo ILIKE ${p} OR i.codigo_inventario ILIKE ${p} OR s.nombre ILIKE ${p} OR s.numero_control ILIKE ${p})`)
  }
  if (filtros.estado) {
    parametros.push(filtros.estado)
    condiciones.push(`a.estado = $${parametros.length}`)
  }
  if (filtros.inventario_id) {
    parametros.push(filtros.inventario_id)
    condiciones.push(`a.inventario_id = $${parametros.length}`)
  }
  if (filtros.solicitante_id) {
    parametros.push(filtros.solicitante_id)
    condiciones.push(`a.solicitante_id = $${parametros.length}`)
  }
  if (filtros.area_id) {
    parametros.push(filtros.area_id)
    condiciones.push(`a.area_id = $${parametros.length}`)
  }
  if (filtros.desde) {
    parametros.push(`${filtros.desde}T00:00:00Z`)
    condiciones.push(`a.fecha_solicitud >= $${parametros.length}`)
  }
  if (filtros.hasta) {
    parametros.push(`${filtros.hasta}T23:59:59Z`)
    condiciones.push(`a.fecha_solicitud <= $${parametros.length}`)
  }

  const donde = condiciones.join(' AND ')
  const db = useDb()
  try {
    const conteo = await db.query<{ total: number }>(
      `SELECT count(*)::int AS total FROM apartados a
        JOIN inventario i ON i.id = a.inventario_id
        JOIN solicitantes s ON s.id = a.solicitante_id
        WHERE ${donde}`,
      parametros
    )
    const total = conteo.rows[0]?.total ?? 0
    const offset = (filtros.pagina - 1) * filtros.limite
    const { rows } = await db.query(
      `SELECT a.*, i.codigo_inventario, i.nombre_articulo,
              s.nombre AS solicitante_nombre, s.apellidos AS solicitante_apellidos,
              s.numero_control, s.tipo AS solicitante_tipo,
              ar.nombre AS area_nombre, u.nombre AS usuario_nombre,
              (a.fecha_limite < now()) AS vencido
         FROM apartados a
         JOIN inventario i ON i.id = a.inventario_id
         JOIN solicitantes s ON s.id = a.solicitante_id
         JOIN areas ar ON ar.id = a.area_id
         LEFT JOIN usuarios u ON u.id = a.creado_por
        WHERE ${donde}
        ORDER BY ${ORDENES[filtros.orden] ?? 'a.fecha_solicitud'} ${filtros.direccion === 'asc' ? 'ASC' : 'DESC'}, a.id DESC
        LIMIT $${parametros.length + 1} OFFSET $${parametros.length + 2}`,
      [...parametros, filtros.limite, offset]
    )
    const indicadores = await db.query<{ estado: string; total: number }>(
      `SELECT estado, count(*)::int AS total FROM apartados GROUP BY estado`
    )
    const resumen: Record<string, number> = {}
    for (const fila of indicadores.rows) resumen[fila.estado] = fila.total

    return {
      items: rows,
      total,
      pagina: filtros.pagina,
      paginas: Math.max(1, Math.ceil(total / filtros.limite)),
      resumen
    }
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
